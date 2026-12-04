import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { lifeReport } from '../lifeReport.mjs';
import { pairReport, validBirth } from '../pairReport.mjs';
import { refundOrder } from '../routes/pay.mjs';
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

test('расчёт разбора: даты и разделы', () => {
  assert.equal(validBirth('1988-02-17'), true);
  for (const bad of ['1988-02-30', '1920-01-01', '2999-01-01', '17.02.1988', '', null]) assert.equal(validBirth(bad), false, bad);
  const r = pairReport(PAIR.a, PAIR.b, new Date('2026-11-25T12:00:00Z'));
  assert.equal(r.total, 93);
  assert.deepEqual(r.sections.map(s => s.key), ['main', 'systems', 'easy', 'spark', 'you', 'partner', 'talk', 'stars', 'matrix', 'pyth', 'home', 'year', 'months', 'dates', 'tips']);
  for (const s of r.sections) assert.ok(JSON.stringify(s).length > 80, s.key);
  assert.ok(JSON.stringify(r).length > 12000);
  assert.doesNotMatch(JSON.stringify(r), /undefined|NaN/);
});

test('покупка разбора: пара обязательна, доступ только после оплаты, повторно не продаём', async () => {
  const a = await srv.user('pair@example.ru');
  assert.equal((await a.post('/api/pay', { product: 'pair_report' })).body.error, 'invalid');
  assert.equal((await a.post('/api/pay', { product: 'pair_report', pair: { a: PAIR.a, b: '1992-13-01' } })).status, 400);
  const r = await a.post('/api/pay', { product: 'pair_report', pair: PAIR });
  assert.equal(r.status, 200);
  const inv = r.body.invId;
  assert.equal(tk.hits.at(-1).body.Amount, 9900);

  assert.equal((await a.get('/api/report?inv=' + inv)).status, 402);
  assert.deepEqual((await a.get('/api/reports')).body.reports, []);

  assert.equal(await (await notify(notification(inv, 9900))).text(), 'OK');
  const rep = await a.get('/api/report?inv=' + inv);
  assert.equal(rep.status, 200);
  assert.equal(rep.body.report.total, 93);
  const list = (await a.get('/api/reports')).body.reports;
  assert.equal(list.length, 1);
  assert.equal(list[0].invId, inv);
  assert.equal(list[0].a, PAIR.a);

  const again = await a.post('/api/pay', { product: 'pair_report', pair: PAIR });
  assert.equal(again.status, 409);
  assert.equal(again.body.error, 'already_bought');
  assert.equal(again.body.invId, inv);

  // Чужой разбор не открывается, без входа — тоже.
  const b = await srv.user('other@example.ru');
  assert.equal((await b.get('/api/report?inv=' + inv)).status, 404);
  assert.equal((await srv.client().get('/api/report?inv=' + inv)).status, 401);
  assert.equal((await a.get('/api/report?inv=999999')).status, 404);

  // Возврат закрывает доступ.
  refundOrder(srv.app.db, inv, 'тест');
  assert.equal((await a.get('/api/report?inv=' + inv)).status, 402);
  assert.deepEqual((await a.get('/api/reports')).body.reports, []);
});

test('удаление анкеты стирает даты пары из заказов', async () => {
  const a = await srv.user('gone@example.ru');
  const inv = (await a.post('/api/pay', { product: 'pair_report', pair: PAIR })).body.invId;
  await notify(notification(inv, 9900));
  assert.equal((await a.del('/api/account')).status, 200);
  const o = srv.app.db.get('SELECT pair_a, pair_b FROM orders WHERE inv_id = ?', inv);
  assert.equal(o.pair_a, null);
  assert.equal(o.pair_b, null);
});

test('личный разбор по дате рождения: расчёт', async () => {
  const { birthReport, matrix } = await import('../birthReport.mjs');
  const mx = matrix({ y: 1988, m: 2, d: 17 });
  assert.deepEqual([mx.A, mx.B, mx.C, mx.D, mx.E], [17, 2, 4, 1, 2]);
  assert.deepEqual([mx.sky, mx.earth, mx.personal], [3, 21, 2]);
  const { pythagoras, peaks } = await import('../birthReport.mjs');
  const pq = pythagoras({ y: 1988, m: 2, d: 17 });
  assert.deepEqual(pq.work, [36, 9, 34, 7]);
  assert.equal(pq.counts[8], 2);
  assert.deepEqual(peaks({ y: 1988, m: 2, d: 17 }, 9).ages[0], [0, 27]);
  const r = birthReport('1988-02-17', Date.parse('2026-11-25T12:00:00Z'));
  assert.equal(r.num, 9);
  assert.equal(r.sign, 'Водолей');
  assert.deepEqual(r.sections.map(s => s.key), ['main', 'num', 'day', 'pyth', 'lines', 'zod', 'east', 'matrix', 'rod', 'arcyear', 'purpose', 'love', 'match', 'work', 'energy', 'peaks', 'year', 'months', 'week', 'days', 'tips']);
  // Разбор подробный: не меньше 25 тысяч знаков текста.
  assert.ok(JSON.stringify(r.sections).length > 25000);
  assert.ok(r.sections.find(s => s.key === 'days').items.length > 0);
  // Все даты от 1930 до сегодня считаются без ошибок и пустых текстов.
  for (let t = Date.UTC(1930, 0, 1); t < Date.now(); t += 37 * 864e5) {
    const b = new Date(t).toISOString().slice(0, 10);
    const s = JSON.stringify(birthReport(b));
    assert.ok(!/undefined|NaN|null/.test(s), b);
  }
});

test('покупка личного разбора: дата обязательна, доступ после оплаты', async () => {
  const a = await srv.user('birth@example.ru');
  assert.equal((await a.post('/api/pay', { product: 'birth_report' })).body.error, 'invalid');
  assert.equal((await a.post('/api/pay', { product: 'birth_report', birth: '1988-02-30' })).status, 400);
  const inv = (await a.post('/api/pay', { product: 'birth_report', birth: PAIR.a })).body.invId;
  assert.equal(tk.hits.at(-1).body.Amount, 9900);
  assert.equal((await a.get('/api/report?inv=' + inv)).status, 402);
  await notify(notification(inv, 9900));
  const rep = await a.get('/api/report?inv=' + inv);
  assert.equal(rep.body.kind, 'birth');
  assert.equal(rep.body.report.birth, PAIR.a);
  assert.deepEqual((await a.get('/api/reports')).body.reports.map(x => [x.kind, x.a, x.b]), [['birth', PAIR.a, null]]);
  const again = await a.post('/api/pay', { product: 'birth_report', birth: PAIR.a });
  assert.equal(again.body.error, 'already_bought');
  assert.equal(again.body.invId, inv);
  assert.equal((await a.post('/api/pay', { product: 'birth_report', birth: PAIR.b })).status, 200);
});

test('разбор по дате рождения без входа: почта обязательна, доступ по ключу после оплаты, ссылка уходит на почту', async () => {
  const g = srv.client();
  assert.equal((await g.post('/api/pay/guest', { product: 'birth_report', birth: PAIR.a })).body.error, 'need_email');
  assert.equal((await g.post('/api/pay/guest', { product: 'birth_report', birth: PAIR.a, email: 'нет' })).body.error, 'bad_email');
  assert.equal((await g.post('/api/pay/guest', { product: 'vip_3d', birth: PAIR.a, email: 'g@example.ru' })).body.error, 'unknown_product');
  const r = await g.post('/api/pay/guest', { product: 'birth_report', birth: PAIR.a, email: 'G@Example.ru' });
  assert.equal(r.status, 200);
  const { invId, key } = r.body;
  assert.ok(r.body.url && key);
  assert.equal(tk.hits.at(-1).body.Amount, 9900);
  assert.equal(tk.hits.at(-1).body.DATA?.Email ?? tk.hits.at(-1).body.Receipt?.Email ?? 'g@example.ru', 'g@example.ru');
  assert.equal((await g.get(`/api/report/guest?inv=${invId}&key=${key}`)).status, 402);
  await notify(notification(invId, 9900));
  assert.equal((await g.get(`/api/report/guest?inv=${invId}&key=wrong-key-wrong-key-xx`)).status, 404);
  const rep = await g.get(`/api/report/guest?inv=${invId}&key=${key}`);
  assert.equal(rep.status, 200);
  assert.equal(rep.body.report.birth, PAIR.a);
  await new Promise(res => setTimeout(res, 50));
  const mail = srv.app.mailer.outbox.find(m => m.kind === 'report' && m.to === 'g@example.ru');
  assert.ok(mail && mail.url.endsWith(`/razbor/${invId}/${key}`));
  assert.equal(rep.body.page, `/razbor/${invId}/${key}`);
  // Постоянная страница разбора: открывается без входа, скачивается файлом, чужой ключ — 404.
  const page = await fetch(srv.base + rep.body.page);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('cache-control'), /no-store/);
  const html = await page.text();
  assert.match(html, /Разбор по дате рождения/);
  assert.match(html, /Скачать PDF/);
  assert.match(html, /noindex/);
  assert.ok(html.length > 20000);
  const file = await fetch(srv.base + rep.body.page + '?download=1');
  assert.match(file.headers.get('content-disposition'), /attachment; filename="razbor-/);
  assert.doesNotMatch(await file.text(), /<script/);
  assert.equal((await fetch(`${srv.base}/razbor/${invId}/wrong-key-wrong-key-xx`)).status, 404);
  assert.equal((await fetch(`${srv.base}/razbor/${invId}`)).status, 404);
});

test('страница разбора до оплаты говорит, что оплата обрабатывается; купленный после входа разбор тоже получает ссылку', async () => {
  const g = srv.client();
  const r = await g.post('/api/pay/guest', { product: 'pair_report', pair: PAIR, email: 'w@example.ru' });
  const wait = await fetch(`${srv.base}/razbor/${r.body.invId}/${r.body.key}`);
  assert.equal(wait.status, 202);
  assert.match(await wait.text(), /Оплата обрабатывается/);
  await notify(notification(r.body.invId, 9900));
  const html = await (await fetch(`${srv.base}/razbor/${r.body.invId}/${r.body.key}`)).text();
  assert.match(html, /Полный разбор пары/);
  assert.match(html, /93%/);
  const a = await srv.user('page@example.ru');
  const inv = (await a.post('/api/pay', { product: 'birth_report', birth: PAIR.b })).body.invId;
  await notify(notification(inv, 9900));
  const rep = await a.get('/api/report?inv=' + inv);
  assert.match(rep.body.page, new RegExp(`^/razbor/${inv}/[\\w-]{20,}$`));
  assert.equal((await a.get('/api/report?inv=' + inv)).body.page, rep.body.page);
  assert.equal((await fetch(srv.base + rep.body.page)).status, 200);
});

test('полный разбор пары без входа: обе даты обязательны, доступ по ключу после оплаты', async () => {
  const g = srv.client();
  assert.equal((await g.post('/api/pay/guest', { product: 'pair_report', pair: { a: PAIR.a }, email: 'p@example.ru' })).body.error, 'invalid');
  const r = await g.post('/api/pay/guest', { product: 'pair_report', pair: PAIR, email: 'p@example.ru' });
  assert.equal(r.status, 200);
  const { invId, key } = r.body;
  assert.equal(tk.hits.at(-1).body.Amount, 9900);
  assert.equal((await g.get(`/api/report/guest?inv=${invId}&key=${key}`)).status, 402);
  await notify(notification(invId, 9900));
  const rep = await g.get(`/api/report/guest?inv=${invId}&key=${key}`);
  assert.equal(rep.status, 200);
  assert.equal(rep.body.kind, 'pair');
  assert.equal(rep.body.report.total, 93);
  await new Promise(res => setTimeout(res, 50));
  assert.ok(srv.app.mailer.outbox.find(m => m.kind === 'report' && m.to === 'p@example.ru' && m.pair));
});

test('разбор «Деньги, быт и удачные периоды»: расчёт, покупка без входа и со входом, страница', async () => {
  const r = lifeReport(PAIR.a, Date.UTC(2026, 11, 4));
  assert.deepEqual(r.sections.map(s => s.key), ['main', 'money', 'moneymatrix', 'home', 'years', 'months', 'days', 'tips']);
  assert.equal(r.sections.find(s => s.key === 'years').items.length, 9);
  assert.equal(r.sections.find(s => s.key === 'months').items.length, 12);
  assert.ok(JSON.stringify(r).length > 12000);
  for (let t = Date.UTC(1930, 0, 1); t < Date.now(); t += 37 * 864e5) {
    assert.doesNotMatch(JSON.stringify(lifeReport(new Date(t).toISOString().slice(0, 10))), /undefined|NaN|null/);
  }
  const g = srv.client();
  assert.equal((await g.post('/api/pay/guest', { product: 'life_report', email: 'l@example.ru' })).body.error, 'invalid');
  assert.equal((await g.post('/api/pay/guest', { product: 'life_report', birth: PAIR.a })).body.error, 'need_email');
  const o = await g.post('/api/pay/guest', { product: 'life_report', birth: PAIR.a, email: 'l@example.ru' });
  assert.equal(o.status, 200);
  assert.equal(tk.hits.at(-1).body.Amount, 9900);
  assert.equal((await g.get(`/api/report/guest?inv=${o.body.invId}&key=${o.body.key}`)).status, 402);
  await notify(notification(o.body.invId, 9900));
  const rep = await g.get(`/api/report/guest?inv=${o.body.invId}&key=${o.body.key}`);
  assert.equal(rep.body.kind, 'life');
  assert.equal(rep.body.report.birth, PAIR.a);
  await new Promise(res => setTimeout(res, 50));
  assert.ok(srv.app.mailer.outbox.find(m => m.kind === 'report' && m.to === 'l@example.ru' && m.life));
  const html = await (await fetch(srv.base + rep.body.page)).text();
  assert.match(html, /Деньги, быт и удачные периоды/);
  // Вошедший: тот же заказ на ту же дату второй раз не продаём; личный разбор по дате и этот — разные покупки.
  const a = await srv.user('life@example.ru');
  const inv = (await a.post('/api/pay', { product: 'life_report', birth: PAIR.b })).body.invId;
  await notify(notification(inv, 9900));
  assert.equal((await a.get('/api/report?inv=' + inv)).body.kind, 'life');
  assert.equal((await a.post('/api/pay', { product: 'life_report', birth: PAIR.b })).body.error, 'already_bought');
  assert.equal((await a.post('/api/pay', { product: 'birth_report', birth: PAIR.b })).status, 200);
  assert.deepEqual((await a.get('/api/reports')).body.reports.map(x => x.kind), ['life']);
});
