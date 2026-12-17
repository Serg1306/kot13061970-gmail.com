import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { alertOffUrl, runMatchAlerts } from '../matchAlert.mjs';
import { refundOrder } from '../routes/pay.mjs';
import { JPEG, startServer } from './helpers.mjs';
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
const mails = (to, kind) => srv.app.mailer.outbox.filter(m => m.to === to && m.kind === kind);

test('«Сообщим, когда появится ваш человек»: письмо о новой анкете от 85%, раз в сутки, отписка ссылкой', async () => {
  const a = await srv.user('alert-a@example.ru', { birth: '1988-02-17', g: 'f', seek: 'm' });
  const on = await a.put('/api/settings', { matchAlert: true });
  assert.equal(on.status, 200);
  assert.equal(on.body.user.matchAlert, true);
  assert.equal((await a.put('/api/settings', { matchAlert: 'yes' })).status, 400);

  // Совместимость 93%, мужчина, ищет женщину, с фото — подходит.
  const b = await srv.user('alert-b@example.ru', { birth: '1992-03-24', g: 'm', seek: 'f' });
  // Та же дата, но без фото — не считается; с фото, но ищет мужчин — не подходит по полу.
  await srv.user('alert-c@example.ru', { birth: '1992-03-24', g: 'm', seek: 'f' });
  const d = await srv.user('alert-d@example.ru', { birth: '1992-03-24', g: 'm', seek: 'm' });
  assert.equal((await b.post('/api/photos', { dataUrl: JPEG })).status, 200);
  assert.equal((await d.post('/api/photos', { dataUrl: JPEG })).status, 200);

  const sent = await runMatchAlerts(srv.app, Date.now() + 1000);
  assert.equal(sent, 1);
  const m = mails('alert-a@example.ru', 'matchAlert');
  assert.equal(m.length, 1);
  assert.equal(m[0].n, 1);
  assert.equal(m[0].best, 93);
  assert.match(m[0].off, /\/api\/match-alert\/off\?u=/);

  // Второй раз в те же сутки — не пишем.
  await runMatchAlerts(srv.app, Date.now() + 2000);
  assert.equal(mails('alert-a@example.ru', 'matchAlert').length, 1);

  // Отписка: чужой ключ не подходит, правильная ссылка выключает подписку.
  const off = new URL(alertOffUrl(srv.app, a.id), 'http://x');
  assert.equal((await fetch(`${srv.base}/api/match-alert/off?u=${a.id}&k=wrongwrongwrongwrongwr`)).status, 400);
  const r = await fetch(`${srv.base}${off.pathname}${off.search}`);
  assert.equal(r.status, 200);
  assert.equal(srv.app.db.get('SELECT match_alert FROM users WHERE id = ?', a.id).match_alert, 0);
});

test('подарочный сертификат на разбор: покупка без входа, открытка, активация один раз', async () => {
  const g = srv.client();
  const r = await g.post('/api/pay/guest', { product: 'gift_report_full', email: 'giver@example.ru' });
  assert.equal(r.status, 200);
  assert.equal(tk.hits.at(-1).body.Amount, 19900);
  const gift = srv.app.db.get('SELECT * FROM gift_codes WHERE inv_id = ?', r.body.invId);
  assert.equal(gift.status, 'unpaid');
  const url = `/podarok/${gift.code.slice(0, 4)}-${gift.code.slice(4)}`;
  assert.match(await (await fetch(srv.base + url)).text(), /Оплата обрабатывается/);

  await notify(notification(r.body.invId, 19900));
  assert.equal(srv.app.db.get('SELECT status FROM gift_codes WHERE code = ?', gift.code).status, 'new');
  const mail = mails('giver@example.ru', 'gift');
  assert.equal(mail.length, 1);
  assert.ok(mail[0].url.endsWith(url));

  // Ссылку на открытку после возврата с оплаты отдаём только с ключом заказа.
  assert.equal((await g.post('/api/pay-confirm', { invId: r.body.invId })).body.giftUrl, undefined);
  assert.equal((await g.post('/api/pay-confirm', { invId: r.body.invId, key: r.body.key })).body.giftUrl, url);

  const page = await (await fetch(srv.base + url)).text();
  assert.match(page, /value="friend_full_report"/);
  assert.match(page, /value="birth_report"/);

  assert.equal((await g.post('/api/gift/redeem', { code: gift.code, product: 'friend_full_report', a: '1988-02-17' })).body.error, 'bad_date');
  const ok = await g.post('/api/gift/redeem', { code: gift.code.toLowerCase(), product: 'friend_full_report', a: '1988-02-17', b: '1992-03-24' });
  assert.equal(ok.status, 200);
  const rep = await fetch(srv.base + ok.body.page);
  assert.equal(rep.status, 200);
  assert.match(await rep.text(), /Полный разбор друзей: дружба и работа/);
  const again = await g.post('/api/gift/redeem', { code: gift.code, product: 'birth_report', a: '1988-02-17' });
  assert.equal(again.body.error, 'used');
  assert.match(await (await fetch(srv.base + url)).text(), /Подарок уже получен/);

  // Сертификат за 99 ₽ не открывает разбор за 199 ₽.
  const small = await g.post('/api/pay/guest', { product: 'gift_report', email: 'giver@example.ru' });
  await notify(notification(small.body.invId, 9900));
  const sc = srv.app.db.get('SELECT code FROM gift_codes WHERE inv_id = ?', small.body.invId).code;
  assert.equal((await g.post('/api/gift/redeem', { code: sc, product: 'friend_full_report', a: '1988-02-17', b: '1992-03-24' })).body.error, 'bad_product');
  // Возврат неиспользованного сертификата отменяет его.
  refundOrder(srv.app.db, small.body.invId, 'тест');
  assert.equal((await fetch(`${srv.base}/podarok/${sc}`)).status, 404);
  assert.equal((await g.post('/api/gift/redeem', { code: sc, product: 'birth_report', a: '1988-02-17' })).status, 404);
  assert.equal((await g.post('/api/gift/redeem', { code: 'NOPE1234', product: 'birth_report', a: '1988-02-17' })).status, 404);
});

test('VIP в подарок: только вошедшему, начисляется на его анкету', async () => {
  const buyer = await srv.user('vip-giver@example.ru');
  assert.equal((await buyer.post('/api/pay', { product: 'gift_vip' })).body.error, 'use_guest');
  const r = await srv.client().post('/api/pay/guest', { product: 'gift_vip', email: 'vip-giver@example.ru' });
  assert.equal(tk.hits.at(-1).body.Amount, 59900);
  await notify(notification(r.body.invId, 59900));
  const code = srv.app.db.get('SELECT code FROM gift_codes WHERE inv_id = ?', r.body.invId).code;
  // Сам покупатель VIP не получил: это подарок.
  assert.equal(srv.app.db.get("SELECT vip_until FROM users WHERE email = 'vip-giver@example.ru'").vip_until, 0);
  assert.match(await (await fetch(`${srv.base}/podarok/${code}`)).text(), /\?gift=/);

  assert.equal((await srv.client().post('/api/gift/redeem', { code })).status, 401);
  const friend = await srv.user('vip-friend@example.ru');
  const got = await friend.post('/api/gift/redeem', { code });
  assert.equal(got.status, 200);
  assert.equal(got.body.days, 30);
  assert.ok(got.body.wallet.vipUntil > Date.now() + 29 * 86400e3);
  assert.equal((await friend.post('/api/gift/redeem', { code })).body.error, 'used');
});
