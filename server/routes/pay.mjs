// Оплата через Т-Кассу. Запросы к API и подписи — в server/tkassa.mjs;
// здесь привязка заказа к пользователю и начисление ровно один раз.
import {
  CATALOG, checkNotification, initPayment, isConfigured, isEmail, isPhone, newInvId, orderState, priceKopecks, settings,
} from '../tkassa.mjs';
import { fail, text } from '../http.mjs';
import { textFor } from '../langs.mjs';
import { DAY, addEvent, isVip, walletOf, visibleUser } from '../model.mjs';
import { validBirth } from '../pairReport.mjs';
import { REPORTS, REPORT_IN, publicReport, orderComplete } from '../reports.mjs';
import crypto from 'node:crypto';
import { ensureReportKey, reportPath } from '../reportPage.mjs';
import { activateGiftForOrder, cancelGiftForOrder, createGiftCode, giftPath, redeemReport, redeemVip } from '../gifts.mjs';

// Разборы по дате и паре: личные (одна дата) и пары (две даты) оплачиваются без начислений на аккаунт.
const isReportProduct = pr => Boolean(pr && (pr.birthReport || pr.pairReport || pr.lifeReport || pr.friendReport));
// Разборы на двоих (пара, друзья): даты обеих сторон приходят в body.pair.a и body.pair.b.
const twoDates = pr => Boolean(pr && (pr.pairReport || pr.friendReport));

const PAID_TEXT = {
  ru: t => `Оплата получена: ${t}. Спасибо!`,
  en: t => `Payment received: ${t}. Thank you!`,
  kk: t => `Төлем алынды: ${t}. Рахмет!`,
  uz: t => `Toʻlov qabul qilindi: ${t}. Rahmat!`,
  de: t => `Zahlung erhalten: ${t}. Danke!`,
  es: t => `Pago recibido: ${t}. ¡Gracias!`,
  fr: t => `Paiement reçu : ${t}. Merci !`,
};

// Начислить оплаченный заказ. Возвращает true, если начислено сейчас, false — если уже было начислено раньше.
export function creditOrder(db, invId) {
  return db.tx(() => {
    const order = db.get('SELECT * FROM orders WHERE inv_id = ?', invId);
    if (!order) return false;
    const now = Date.now();
    const r = db.run("UPDATE orders SET status = 'paid', paid_at = ? WHERE inv_id = ? AND status = 'new'", now, invId);
    if (!r.changes) return false;
    if (CATALOG[order.product]?.gift) { activateGiftForOrder(db, invId, now); return true; }
    if (!order.user_id) return true; // разбор, купленный без входа: начислять в кабинет нечего
    const product = CATALOG[order.product];
    if (product.vipDays) {
      db.run('UPDATE users SET vip_until = MAX(vip_until, ?) + ? WHERE id = ?', now, product.vipDays * DAY, order.user_id);
    }
    if (product.coins) db.run('UPDATE users SET coins = coins + ? WHERE id = ?', product.coins, order.user_id);
    if (product.boostDays) {
      db.run('UPDATE users SET boost_until = MAX(boost_until, ?) + ? WHERE id = ?', now, product.boostDays * DAY, order.user_id);
    }
    const lang = db.get('SELECT lang FROM users WHERE id = ?', order.user_id)?.lang;
    addEvent(db, order.user_id, 'system', null, textFor(PAID_TEXT, lang)(product.title));
    return true;
  });
}

// Разбор, купленный без входа: ссылка с ключом приходит на почту из окна оплаты (на неё же банк шлёт чек).
export function guestReportUrl(base, order) {
  return `${String(base || '').replace(/\/$/, '')}${reportPath(order)}`;
}
export async function mailGuestReport(app, invId) {
  const o = app.db.get('SELECT * FROM orders WHERE inv_id = ?', invId);
  if (!o || !o.guest_key || !o.guest_email || o.status !== 'paid') return;
  if (CATALOG[o.product]?.gift) {
    const g = app.db.get('SELECT code FROM gift_codes WHERE inv_id = ?', invId);
    if (!g) return;
    try { await app.mailer.send(o.guest_email, 'gift', 'ru', { url: `${String(app.config.publicUrl || '').replace(/\/$/, '')}${giftPath(g.code)}`, code: giftPath(g.code).split('/').pop(), title: CATALOG[o.product].title }); }
    catch (e) { app.log.warn(`почта: не удалось отправить сертификат ${invId}: ${e.message}`); }
    return;
  }
  if (o.user_id) return;
  try { await app.mailer.send(o.guest_email, 'report', 'ru', { url: guestReportUrl(app.config.publicUrl, o), pair: o.product === 'pair_report', life: o.product === 'life_report', title: REPORTS[o.product]?.title }); }
  catch (e) { app.log.warn(`почта: не удалось отправить ссылку на разбор ${invId}: ${e.message}`); }
}

const REFUND_TEXT = {
  ru: t => `Покупка «${t}» отменена, деньги возвращаются на карту.`,
  en: t => `Purchase "${t}" was cancelled and refunded.`,
  kk: t => `«${t}» сатып алуы тоқтатылды, ақша картаға қайтарылады.`,
  uz: t => `«${t}» xaridi bekor qilindi, pul kartaga qaytariladi.`,
  de: t => `Der Kauf „${t}“ wurde storniert, das Geld wird auf die Karte zurückerstattet.`,
  es: t => `La compra «${t}» se ha cancelado y el dinero se devuelve a la tarjeta.`,
  fr: t => `L'achat « ${t} » a été annulé, l'argent est remboursé sur la carte.`,
};

// Возврат: только для оплаченного счёта. Услуга отменяется на сайте (монеты списываются, но не ниже нуля;
// срок VIP сокращается на купленные дни, но не раньше текущего момента). Деньги возвращает оператор в личном кабинете Т-Бизнеса (Т-Касса).
export function refundOrder(db, invId, note) {
  return db.tx(() => {
    const order = db.get('SELECT * FROM orders WHERE inv_id = ?', invId);
    if (!order) fail(404, 'not_found');
    if (order.status !== 'paid') fail(400, 'not_paid');
    const now = Date.now();
    db.run("UPDATE orders SET status = 'refunded', refunded_at = ?, refund_note = ? WHERE inv_id = ?", now, note, invId);
    const product = CATALOG[order.product];
    if (product?.gift) cancelGiftForOrder(db, invId);
    if (order.user_id && product) {
      if (product.coins) db.run('UPDATE users SET coins = MAX(0, coins - ?) WHERE id = ?', product.coins, order.user_id);
      if (product.vipDays) db.run('UPDATE users SET vip_until = MAX(?, vip_until - ?) WHERE id = ?', now, product.vipDays * DAY, order.user_id);
      if (product.boostDays) db.run('UPDATE users SET boost_until = MAX(?, boost_until - ?) WHERE id = ?', now, product.boostDays * DAY, order.user_id);
      const lang = db.get('SELECT lang FROM users WHERE id = ?', order.user_id)?.lang;
      addEvent(db, order.user_id, 'system', null, textFor(REFUND_TEXT, lang)(product.title));
    }
    return db.get('SELECT * FROM orders WHERE inv_id = ?', invId);
  });
}

// Сверка заказа с Т-Кассой (метод CheckOrder). Если там оплачено — начисляем (идемпотентно).
export async function checkOrder(app, invId) {
  const { db } = app;
  const s = settings(app.config.env);
  if (!isConfigured(s)) fail(503, 'not_configured');
  const order = db.get('SELECT * FROM orders WHERE inv_id = ?', invId);
  if (!order) fail(404, 'not_found');
  db.run('UPDATE orders SET last_checked_at = ? WHERE inv_id = ?', Date.now(), invId);
  let st;
  try {
    st = await orderState(s, invId);
  } catch (e) {
    app.log.warn(`tkassa: сверка заказа ${invId} не удалась: ${e.message}`);
    fail(502, 'tkassa_unavailable');
  }
  const paid = st.paid && st.amount === priceKopecks(order.product);
  if (st.paid && !paid) app.log.error(`tkassa: заказ ${invId} оплачен на другую сумму (${st.amount} коп.)`);
  const credited = paid ? creditOrder(db, invId) : false;
  if (credited) { app.log.info(`tkassa: заказ ${invId} оплачен (найден сверкой)`); mailGuestReport(app, invId); }
  return { state: st.state, paid, credited };
}

// Фоновая сверка: неоплаченные заказы возрастом от 5 минут до 48 часов, не чаще раза в 30 минут на заказ.
export async function checkPendingOrders(app) {
  if (!isConfigured(settings(app.config.env))) return 0;
  const now = Date.now();
  const due = app.db.all(`SELECT inv_id FROM orders WHERE status = 'new' AND created_at <= ? AND created_at >= ?
    AND (last_checked_at IS NULL OR last_checked_at < ?) ORDER BY created_at LIMIT 50`, now - 5 * 60e3, now - 48 * 3600e3, now - 30 * 60e3);
  for (const o of due) {
    try { await checkOrder(app, o.inv_id); } catch { /* сеть недоступна — попробуем в следующий раз */ }
  }
  return due.length;
}

// Адрес сайта для ссылок возврата: PUBLIC_URL, а без него — адрес, по которому пришёл запрос.
const siteUrl = (app, req) => app.config.publicUrl || `http://${req.headers.host}`;

export default function payRoutes(route) {
  route('GET', '/api/pay', ({ app }) => {
    const s = settings(app.config.env);
    return { configured: isConfigured(s), test: s.test, catalog: CATALOG };
  }, { auth: 'none' });

  route('POST', '/api/pay', async ({ app, user, body, req }) => {
    const { db } = app;
    const s = settings(app.config.env);
    if (!isConfigured(s)) fail(503, 'not_configured');
    const product = CATALOG[body.product];
    if (!product) fail(400, 'unknown_product');
    // Сертификаты покупаются только через /api/pay/guest: там создаётся код и ссылка на открытку.
    if (product.gift) fail(400, 'use_guest');
    app.limiter.check(`pay:${user.id}`, 20, 3600e3);
    // «Полный разбор вашей пары» из анкеты человека (17.12.2026): вторую дату берём на сервере по id анкеты —
    // браузер её не знает, а в самом разборе дата партнёра скрыта (в анкетах показываем только возраст и знак).
    let partnerId = null;
    if (body.partner !== undefined) {
      if (!product.pairReport) fail(400, 'invalid', { field: 'partner' });
      const other = visibleUser(db, user, String(body.partner));
      if (!other || (other.hide_age && isVip(other)) || !validBirth(other.birth) || !validBirth(user.birth)) fail(400, 'invalid', { field: 'partner' });
      body.pair = { a: user.birth, b: other.birth };
      partnerId = other.id;
    }
    // Полный доступ (выдаёт администратор): разборы открываются без оплаты, заказ на 0 ₽ сразу оплачен.
    if (user.full_access && (isReportProduct(product))) {
      const fp = twoDates(product) ? [body.pair?.a, body.pair?.b] : [body.birth, null];
      if (!fp.filter((x, i) => i === 0 || twoDates(product)).every(validBirth)) fail(400, 'invalid', { field: twoDates(product) ? 'pair' : 'birth' });
      const had = db.get("SELECT inv_id FROM orders WHERE user_id = ? AND product = ? AND status = 'paid' AND pair_a = ? AND pair_b IS ? AND partner_id IS ?", user.id, body.product, ...fp, partnerId);
      if (had) fail(409, 'already_bought', { invId: had.inv_id });
      for (let i = 0; i < 5; i++) {
        const inv = newInvId(), now = Date.now();
        const r = db.run("INSERT OR IGNORE INTO orders (inv_id, user_id, product, price, status, created_at, paid_at, pair_a, pair_b, partner_id) VALUES (?, ?, ?, 0, 'paid', ?, ?, ?, ?, ?)", inv, user.id, body.product, now, now, ...fp, partnerId);
        if (r.changes) return { invId: inv, free: true };
      }
      fail(503, 'try_again');
    }
    // Куда отправить чек (54-ФЗ): почта из окна оплаты, почта или телефон входа, почта из прошлой оплаты.
    // У входа через VK ID логин бывает вида vk:123 — тогда без почты от покупателя платёж не создаём.
    const typed = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (typed && !isEmail(typed)) fail(400, 'bad_email');
    const email = typed || (isEmail(user.email) ? user.email : '') || (isEmail(user.receipt_email) ? user.receipt_email : '');
    const phone = isPhone(user.email) ? user.email : '';
    if (s.receipt && !email && !phone) fail(400, 'need_email');
    // Разборы: личный — дата рождения (pair_a), пары — даты обеих сторон. Одну и ту же дату (пару) второй раз не продаём.
    // Разбор «из анкеты» сравниваем только с такими же (partner_id), иначе подбором дат можно узнать чужую дату.
    const pair = twoDates(product) ? [body.pair?.a, body.pair?.b] : isReportProduct(product) ? [body.birth, null] : [null, null];
    if (isReportProduct(product)) {
      if (!pair.filter((x, i) => i === 0 || twoDates(product)).every(validBirth)) fail(400, 'invalid', { field: twoDates(product) ? 'pair' : 'birth' });
      const had = db.get("SELECT inv_id FROM orders WHERE user_id = ? AND product = ? AND status = 'paid' AND pair_a = ? AND pair_b IS ? AND partner_id IS ?", user.id, body.product, ...pair, partnerId);
      if (had) fail(409, 'already_bought', { invId: had.inv_id });
    }
    if (typed && typed !== user.email && typed !== user.receipt_email) db.run('UPDATE users SET receipt_email = ? WHERE id = ?', typed, user.id);
    // Номер заказа уникален: при совпадении берём другой.
    let invId;
    for (let i = 0; i < 5 && !invId; i++) {
      const candidate = newInvId();
      const r = db.run("INSERT OR IGNORE INTO orders (inv_id, user_id, product, price, status, created_at, pair_a, pair_b, partner_id) VALUES (?, ?, ?, ?, 'new', ?, ?, ?, ?)",
        candidate, user.id, body.product, product.price, Date.now(), ...pair, partnerId);
      if (r.changes) invId = candidate;
    }
    if (!invId) fail(503, 'try_again');
    const base = siteUrl(app, req);
    try {
      const p = await initPayment(s, body.product, {
        invId, email, phone,
        successUrl: `${base}/?pay=ok&order=${invId}`, failUrl: `${base}/?pay=fail`, notificationUrl: `${base}/api/tkassa-notify`,
      });
      db.run('UPDATE orders SET payment_id = ? WHERE inv_id = ?', p.paymentId, invId);
      return { url: p.url, invId };
    } catch (e) {
      app.log.warn(`tkassa: не удалось создать платёж ${invId}: ${e.message}`);
      fail(502, 'tkassa_unavailable');
    }
  }, { auth: 'user' });

  // Разбор по дате рождения без входа: регистрация нужна только для знакомств.
  // Почта обязательна: на неё банк присылает чек, а мы — ссылку на разбор (с секретным ключом).
  route('POST', '/api/pay/guest', async ({ app, body, req, ip }) => {
    const { db } = app;
    const s = settings(app.config.env);
    if (!isConfigured(s)) fail(503, 'not_configured');
    const product = CATALOG[body.product];
    if (!product || !(isReportProduct(product) || product.gift)) fail(400, 'unknown_product');
    app.limiter.check(`payg:${ip}`, 20, 3600e3);
    // личный разбор — одна дата (pair_a), разбор пары — две; у подарочного сертификата дат нет
    const dates = product.gift ? [null, null] : twoDates(product) ? [body.pair?.a, body.pair?.b] : [body.birth, null];
    if (!product.gift && !dates.filter((x, i) => i === 0 || twoDates(product)).every(validBirth)) fail(400, 'invalid', { field: twoDates(product) ? 'pair' : 'birth' });
    const typed = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!typed) fail(400, 'need_email');
    if (!isEmail(typed)) fail(400, 'bad_email');
    const key = crypto.randomBytes(18).toString('base64url');
    let invId;
    for (let i = 0; i < 5 && !invId; i++) {
      const candidate = newInvId();
      const r = db.run("INSERT OR IGNORE INTO orders (inv_id, user_id, product, price, status, created_at, pair_a, pair_b, guest_key, guest_email) VALUES (?, NULL, ?, ?, 'new', ?, ?, ?, ?, ?)",
        candidate, body.product, product.price, Date.now(), ...dates, key, typed);
      if (r.changes) invId = candidate;
    }
    if (!invId) fail(503, 'try_again');
    if (product.gift) createGiftCode(db, invId, body.product);
    const base = siteUrl(app, req);
    try {
      const p = await initPayment(s, body.product, {
        invId, email: typed, phone: '',
        successUrl: `${base}/?pay=ok&order=${invId}&key=${key}`, failUrl: `${base}/?pay=fail`, notificationUrl: `${base}/api/tkassa-notify`,
      });
      db.run('UPDATE orders SET payment_id = ? WHERE inv_id = ?', p.paymentId, invId);
      return { url: p.url, invId, key };
    } catch (e) {
      app.log.warn(`tkassa: не удалось создать платёж ${invId}: ${e.message}`);
      fail(502, 'tkassa_unavailable');
    }
  }, { auth: 'none' });

  route('GET', '/api/report/guest', ({ app, url }) => {
    const inv = String(url.searchParams.get('inv') || ''), key = String(url.searchParams.get('key') || '');
    const o = app.db.get(`SELECT * FROM orders WHERE inv_id = ? AND ${REPORT_IN}`, inv);
    const ok = o && o.guest_key && key.length === o.guest_key.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(o.guest_key));
    if (!ok || !orderComplete(o)) fail(404, 'not_found');
    if (o.status !== 'paid') fail(402, 'not_paid');
    return { invId: o.inv_id, kind: REPORTS[o.product].kind, page: reportPath(o), report: publicReport(o) };
  }, { auth: 'none' });

  // Купленные разборы (для профиля) и сам разбор: только по оплаченному заказу этого пользователя.
  // kind: birth — личный разбор по дате рождения, pair — полный разбор пары.
  route('GET', '/api/reports', ({ app, user }) => ({
    reports: app.db.all(`SELECT o.inv_id, o.product, o.pair_a, o.pair_b, o.paid_at, o.partner_id, u.name AS partner_name FROM orders o
      LEFT JOIN users u ON u.id = o.partner_id WHERE o.user_id = ? AND o.${REPORT_IN} AND o.status = 'paid' ORDER BY o.paid_at DESC`, user.id)
      .map(o => ({ invId: o.inv_id, kind: REPORTS[o.product].kind, a: o.pair_a, b: o.partner_id ? null : o.pair_b, paidAt: o.paid_at,
        ...(o.partner_id ? { partnerName: o.partner_name || '' } : {}) })),
  }), { auth: 'user' });

  route('GET', '/api/report', ({ app, user, url }) => {
    const o = app.db.get(`SELECT * FROM orders WHERE inv_id = ? AND user_id = ? AND ${REPORT_IN}`, String(url.searchParams.get('inv') || ''), user.id);
    if (!orderComplete(o)) fail(404, 'not_found');
    if (o.status !== 'paid') fail(402, 'not_paid');
    const page = reportPath({ inv_id: o.inv_id, guest_key: ensureReportKey(app.db, o) });
    return { invId: o.inv_id, kind: REPORTS[o.product].kind, page, report: publicReport(o) };
  }, { auth: 'user' });

  // Уведомление Т-Кассы об изменении платежа (NotificationURL). Ответ — строка OK, иначе Т-Касса повторит.
  route('POST', '/api/tkassa-notify', ({ app, body }) => {
    const { db, log } = app;
    const s = settings(app.config.env);
    if (!isConfigured(s)) return text('not configured', 503);
    const n = checkNotification(s, body);
    if (!n) return text('bad token', 400);
    const order = db.get('SELECT * FROM orders WHERE inv_id = ?', n.invId);
    if (!order) { log.error(`tkassa: уведомление о неизвестном заказе ${n.invId}`); return text('OK'); }
    if (n.status === 'CONFIRMED' && n.success) {
      if (n.amount !== priceKopecks(order.product)) {
        log.error(`tkassa: заказ ${n.invId} оплачен на другую сумму (${n.amount} коп.)`);
      } else {
        const credited = creditOrder(db, n.invId);
        log.info(`tkassa: заказ ${n.invId} (${order.product}) ${credited ? 'оплачен' : 'уже был начислен'}`);
        if (credited) mailGuestReport(app, n.invId);
      }
    } else if (['REFUNDED', 'PARTIAL_REFUNDED', 'REVERSED'].includes(n.status)) {
      log.warn(`tkassa: по заказу ${n.invId} пришёл статус ${n.status} — оформите возврат в admin.html`);
    }
    return text('OK');
  }, { auth: 'none', csrf: false });

  // Активация подарочного сертификата. Разбор — без входа: создаётся заказ на 0 ₽ и отдаётся ссылка /razbor/….
  // VIP — только вошедшему: начисляется на его анкету.
  route('POST', '/api/gift/redeem', ({ app, body, user, ip }) => {
    app.limiter.check(`gift:${ip}`, 30, 3600e3);
    const code = String(body.code || '');
    if (body.product) {
      const r = redeemReport(app.db, code, String(body.product), { a: body.a, b: body.b });
      if (r.error) fail(r.error === 'not_found' ? 404 : 400, r.error);
      return { page: reportPath(r.order) };
    }
    if (!user) fail(401, 'auth_required');
    const r = redeemVip(app.db, code, user.id);
    if (r.error) fail(r.error === 'not_found' ? 404 : 400, r.error);
    return { days: r.days, wallet: walletOf(app.db.get('SELECT * FROM users WHERE id = ?', user.id)) };
  }, { auth: 'optional' });

  // Возврат на сайт после оплаты (SuccessURL). Ссылка без подписи, поэтому оплату сервер проверяет
  // сам: по уведомлению, которое уже пришло, или запросом CheckOrder к Т-Кассе.
  route('POST', '/api/pay-confirm', async ({ app, body, user, ip }) => {
    const { db } = app;
    if (!isConfigured(settings(app.config.env))) fail(503, 'not_configured');
    app.limiter.check(`confirm:${ip}`, 30, 3600e3);
    const invId = String(body.invId || '');
    let order = db.get('SELECT * FROM orders WHERE inv_id = ?', invId);
    if (!order) fail(404, 'unknown_order');
    if (order.status === 'new') {
      await checkOrder(app, invId);
      order = db.get('SELECT * FROM orders WHERE inv_id = ?', invId);
    }
    if (order.status !== 'paid') return { ok: false, pending: order.status === 'new', invId };
    // fresh — первое подтверждение этого заказа: сайт показывает «Оплата прошла» только один раз.
    const first = db.run('UPDATE orders SET confirmed_at = ? WHERE inv_id = ? AND confirmed_at IS NULL', Date.now(), invId);
    const out = { ok: true, invId, product: order.product, ...CATALOG[order.product], fresh: first.changes === 1 };
    // Подарочный сертификат: ссылку на открытку отдаём только тому, у кого ключ заказа (он был в адресе возврата).
    if (CATALOG[order.product]?.gift && order.guest_key && typeof body.key === 'string' && body.key === order.guest_key) {
      const g = db.get('SELECT code FROM gift_codes WHERE inv_id = ?', invId);
      if (g) out.giftUrl = giftPath(g.code);
    }
    if (user && user.id === order.user_id) out.wallet = walletOf(db.get('SELECT * FROM users WHERE id = ?', user.id));
    return out;
  }, { auth: 'optional' });
}
