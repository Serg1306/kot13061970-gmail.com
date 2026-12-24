// Подарочные сертификаты (17.12.2026). Покупатель оплачивает сертификат (без регистрации, как разбор), после оплаты
// получает на почту код и ссылку /podarok/<код> — красивую страницу-открытку, её можно отправить или распечатать.
// Получатель открывает ссылку и:
//  • сертификат на разбор — выбирает разбор, вводит дату (даты) и сразу получает разбор (заказ на 0 ₽ с ключом);
//  • VIP в подарок — входит или регистрируется на сайте (/?gift=<код>), и VIP начисляется на его анкету.
// Сертификат действует 1 год с оплаты, активируется один раз. Код — 8 знаков без похожих букв и цифр.
import crypto from 'node:crypto';
import { CATALOG, newInvId } from './tkassa.mjs';
import { validBirth } from './pairReport.mjs';
import { REPORTS } from './reports.mjs';

export const GIFT_TTL = 365 * 86400e3;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY = 86400e3;

export const isGift = product => Boolean(CATALOG[product]?.gift);
// Какие разборы можно выбрать по сертификату: все разборы не дороже его номинала.
export const giftReports = product => {
  const g = CATALOG[product]?.gift;
  if (!g?.report) return [];
  return Object.keys(REPORTS).filter(k => CATALOG[k] && CATALOG[k].price <= CATALOG[product].price);
};

export const normCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const showCode = c => `${c.slice(0, 4)}-${c.slice(4)}`;
export const giftPath = code => `/podarok/${showCode(code)}`;

function newCode() {
  const b = crypto.randomBytes(8);
  return Array.from(b, x => ABC[x % ABC.length]).join('');
}

// Код создаётся вместе с заказом (status 'unpaid'), после оплаты становится 'new'.
export function createGiftCode(db, invId, product) {
  for (let i = 0; i < 8; i++) {
    const code = newCode();
    const r = db.run("INSERT OR IGNORE INTO gift_codes (code, inv_id, product, status, created_at) VALUES (?, ?, ?, 'unpaid', ?)", code, invId, product, Date.now());
    if (r.changes) return code;
  }
  throw new Error('gift code');
}
// Вызывается при зачислении оплаты (creditOrder).
export function activateGiftForOrder(db, invId, now = Date.now()) {
  db.run("UPDATE gift_codes SET status = 'new', paid_at = ?, expires = ? WHERE inv_id = ? AND status = 'unpaid'", now, now + GIFT_TTL, invId);
}
// Возврат денег за сертификат: если он ещё не использован, отменяем.
export function cancelGiftForOrder(db, invId) {
  db.run("UPDATE gift_codes SET status = 'cancelled' WHERE inv_id = ? AND status IN ('unpaid', 'new')", invId);
}

export const findGift = (db, code) => (code ? db.get('SELECT * FROM gift_codes WHERE code = ?', normCode(code)) : null);
const giftState = (g, now = Date.now()) => !g ? 'none' : g.status === 'new' && g.expires < now ? 'expired' : g.status;

// Активация сертификата на разбор: создаёт оплаченный заказ на 0 ₽ с ключом и возвращает его.
export function redeemReport(db, code, product, dates, now = Date.now()) {
  return db.tx(() => {
    const g = findGift(db, code);
    const st = giftState(g, now);
    if (st !== 'new') return { error: st === 'used' ? 'used' : st === 'expired' ? 'expired' : st === 'unpaid' ? 'unpaid' : 'not_found' };
    if (!giftReports(g.product).includes(product)) return { error: 'bad_product' };
    const two = REPORTS[product].two;
    const ds = two ? [dates.a, dates.b] : [dates.a, null];
    if (!ds.filter((x, i) => i === 0 || two).every(validBirth)) return { error: 'bad_date' };
    const key = crypto.randomBytes(18).toString('base64url');
    for (let i = 0; i < 5; i++) {
      const inv = newInvId();
      const r = db.run("INSERT OR IGNORE INTO orders (inv_id, user_id, product, price, status, created_at, paid_at, pair_a, pair_b, guest_key) VALUES (?, NULL, ?, 0, 'paid', ?, ?, ?, ?, ?)",
        inv, product, now, now, ...ds, key);
      if (r.changes) {
        db.run("UPDATE gift_codes SET status = 'used', redeemed_at = ?, redeemed_inv = ? WHERE code = ?", now, inv, g.code);
        return { order: db.get('SELECT * FROM orders WHERE inv_id = ?', inv) };
      }
    }
    return { error: 'try_again' };
  });
}

// Активация VIP в подарок на анкету вошедшего человека.
export function redeemVip(db, code, userId, now = Date.now()) {
  return db.tx(() => {
    const g = findGift(db, code);
    const st = giftState(g, now);
    if (st !== 'new') return { error: st === 'used' ? 'used' : st === 'expired' ? 'expired' : st === 'unpaid' ? 'unpaid' : 'not_found' };
    const days = CATALOG[g.product]?.gift?.vipDays;
    if (!days) return { error: 'bad_product' };
    db.run('UPDATE users SET vip_until = MAX(vip_until, ?) + ? WHERE id = ?', now, days * DAY, userId);
    db.run("UPDATE gift_codes SET status = 'used', redeemed_at = ?, redeemed_user = ? WHERE code = ?", now, userId, g.code);
    return { days };
  });
}

/* ---------- страница-открытка ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dateRu = t => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Moscow' });
const DESC = {
  birth_report: 'характер, сильные стороны, любовь, деньги и работа по дате рождения',
  life_report: 'деньги, быт и удачные годы, месяцы и дни',
  pair_report: 'полный разбор пары: где легко, где искрит, матрица и год пары',
  friend_report: 'совместимость с другом или подругой',
  friend_full_report: 'дружба и работа: роли в команде, деньги, общее дело',
};

export function giftPage(db, code) {
  const g = findGift(db, code);
  const st = giftState(g);
  if (st === 'none' || st === 'cancelled') return null;
  const item = CATALOG[g.product];
  const vip = Boolean(item.gift.vipDays);
  const reports = giftReports(g.product);
  const shown = showCode(g.code);
  let body;
  if (st === 'unpaid') {
    body = '<div class="box"><h2>Оплата обрабатывается</h2><p>Как только банк подтвердит оплату, сертификат станет активным. Страница обновится сама.</p></div><meta http-equiv="refresh" content="6">';
  } else if (st === 'expired') {
    body = '<div class="box"><h2>Срок сертификата истёк</h2><p>Сертификат действовал год с момента покупки. Если это ошибка, напишите нам: b1.u@bk.ru.</p></div>';
  } else if (st === 'used') {
    const o = g.redeemed_inv ? db.get('SELECT inv_id, guest_key FROM orders WHERE inv_id = ?', g.redeemed_inv) : null;
    body = `<div class="box"><h2>Подарок уже получен</h2>${o?.guest_key ? `<p><a class="btn" href="/razbor/${encodeURIComponent(o.inv_id)}/${encodeURIComponent(o.guest_key)}">Открыть разбор</a></p>` : '<p>VIP уже начислен на анкету получателя.</p>'}</div>`;
  } else if (vip) {
    body = `<div class="box"><h2>Как получить подарок</h2><ol><li>Нажмите кнопку ниже.</li><li>Войдите или зарегистрируйтесь — это бесплатно, через VK ID, Яндекс ID или почту.</li><li>VIP на ${item.gift.vipDays} дней начислится на вашу анкету автоматически.</li></ol>
<p><a class="btn" href="/?gift=${encodeURIComponent(g.code)}">Получить VIP</a></p></div>`;
  } else {
    body = `<form class="box" id="redeem"><h2>Выберите разбор</h2>
${reports.map((k, i) => `<label class="opt"><input type="radio" name="product" value="${k}" data-two="${REPORTS[k].two ? 1 : 0}"${i === 0 ? ' checked' : ''}> <span><b>${esc(CATALOG[k].title)}</b><br><small>${esc(DESC[k] || '')}</small></span></label>`).join('')}
<label class="date"><span id="la">Дата рождения</span><input type="date" name="a" min="1930-01-01" required></label>
<label class="date" id="bwrap" hidden><span id="lb">Вторая дата рождения</span><input type="date" name="b" min="1930-01-01"></label>
<button class="btn" type="submit">Получить разбор</button><p class="err" id="err" role="alert"></p>
<p class="fine">Разбор откроется сразу, его можно скачать в PDF. Расчёт носит развлекательный характер.</p></form>
<script>
(function () {
  var f = document.getElementById('redeem'), bw = document.getElementById('bwrap'), la = document.getElementById('la'), lb = document.getElementById('lb');
  function sync() { var r = f.querySelector('input[name=product]:checked'), two = r && r.dataset.two === '1', fr = r && /friend/.test(r.value);
    bw.hidden = !two; f.b.required = two; la.textContent = two ? 'Ваша дата рождения' : 'Дата рождения'; lb.textContent = fr ? 'Дата друга' : 'Дата партнёра'; }
  f.addEventListener('change', sync); sync();
  f.addEventListener('submit', async function (e) {
    e.preventDefault(); var err = document.getElementById('err'); err.textContent = '';
    var btn = f.querySelector('button'); btn.disabled = true;
    try {
      var r = await fetch('/api/gift/redeem', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Requested-With': 'lvc' },
        body: JSON.stringify({ code: ${JSON.stringify(g.code)}, product: f.querySelector('input[name=product]:checked').value, a: f.a.value, b: f.b.value }) });
      var d = await r.json();
      if (r.ok && d.page) { location.href = d.page; return; }
      err.textContent = { bad_date: 'Проверьте дату рождения.', used: 'Этот сертификат уже использован.', expired: 'Срок сертификата истёк.' }[d.error] || 'Не получилось. Попробуйте ещё раз.';
    } catch (x) { err.textContent = 'Нет связи. Попробуйте ещё раз.'; }
    btn.disabled = false;
  });
})();
</script>`;
  }
  const what = vip ? `VIP-статус на ${item.gift.vipDays} дней` : reports.length > 2 ? 'любой разбор на выбор' : 'разбор на выбор';
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#170b12">
<title>Подарочный сертификат · Любовь в цифрах</title>
<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/fonts/fonts.css">
<style>
:root{--rose:#d42a64;--ink:#2a0c13;--muted:#6b4650;--f:"Golos Text","Segoe UI",Roboto,Arial,system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0;background:#470a1b;color:#fff;font:400 16px/1.55 var(--f)}
.wrap{max-width:640px;margin:0 auto;padding:22px 16px 48px}
.logo{color:#ffc2d4;text-decoration:none;font-weight:700}
.card{margin:16px 0 18px;padding:28px 24px;border-radius:24px;background:linear-gradient(135deg,#d42a64,#5b5bd6);box-shadow:0 20px 50px rgb(0 0 0 / .35);position:relative;overflow:hidden}
.card:after{content:"";position:absolute;right:-60px;top:-60px;width:220px;height:220px;border-radius:50%;background:rgb(255 255 255 / .12)}
.card small{opacity:.85;letter-spacing:.08em;text-transform:uppercase}
.card h1{margin:8px 0 6px;font-size:clamp(26px,6vw,36px);line-height:1.1}
.card p{margin:0 0 8px}.code{display:inline-block;margin-top:10px;padding:8px 14px;border-radius:12px;background:rgb(255 255 255 / .18);font:700 22px/1 ui-monospace,monospace;letter-spacing:.12em}
.box{background:#fff;color:var(--ink);border-radius:20px;padding:20px 20px 16px;margin:0 0 16px}
.box h2{margin:0 0 10px;font-size:21px;color:var(--rose)}
.opt{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:14px;box-shadow:inset 0 0 0 1px #f0d9df;margin:0 0 8px;cursor:pointer}
.opt small{color:var(--muted)}.date{display:grid;gap:4px;margin:12px 0 0;font-weight:600}
.date[hidden]{display:none}.date input{font:inherit;padding:10px 12px;border-radius:12px;border:1px solid #e3c7cf}
.btn{display:inline-block;margin-top:14px;appearance:none;border:0;border-radius:999px;padding:14px 22px;font:600 16px/1 var(--f);background:var(--rose);color:#fff;text-decoration:none;cursor:pointer}
.err{color:#b00020;margin:8px 0 0;min-height:1em}.fine{font-size:13px;color:var(--muted);margin:10px 0 0}
.tools{display:flex;gap:10px;flex-wrap:wrap}.tools button{appearance:none;border:0;border-radius:999px;padding:11px 18px;font:600 14px/1 var(--f);background:rgb(255 255 255 / .14);color:#fff;cursor:pointer}
footer{font-size:13px;opacity:.75;margin-top:22px}footer a{color:inherit}
@media print{body{background:#fff}.tools,.box,footer{display:none}.card{box-shadow:none}}
</style>
<link rel="stylesheet" href="/stranicy.css?v=1">
</head>
<body class="gift">
<div class="wrap">
<header><a class="logo" href="/"><b>Любовь</b> <i>в цифрах</i></a><span class="age">18+</span></header>
<div class="card"><small>Подарочный сертификат</small>
<h1>${esc(what)}</h1>
<p>${vip ? 'Знакомства по дате рождения: кто вам подходит и насколько — в процентах.' : 'Разбор по дате рождения: совместимость, характер и удачные периоды — по четырём системам.'}</p>
<span class="code">${esc(shown)}</span>
${g.expires ? `<p style="margin-top:12px;font-size:14px;opacity:.9">Действует до ${esc(dateRu(g.expires))}</p>` : ''}</div>
<div class="tools"><button type="button" id="share">Отправить ссылку</button><button type="button" id="print">Распечатать</button></div>
<p style="font-size:14px;opacity:.8;margin:10px 0 18px">Подарите эту ссылку — получатель откроет её и активирует подарок.</p>
${body}
<footer><p>Сервис «Любовь в цифрах», lyubovvcifrah.ru. ООО «ЦИФРА И РЕШЕНИЕ», ИНН 6684050640. <a href="/oferta.html">Оферта</a>. 18+</p></footer>
</div>
<script>
document.getElementById('print').addEventListener('click', function () { window.print(); });
document.getElementById('share').addEventListener('click', async function () {
  var u = location.origin + location.pathname;
  try { if (navigator.share) { await navigator.share({ title: 'Подарок для вас', url: u }); return; } await navigator.clipboard.writeText(u); this.textContent = 'Ссылка скопирована'; } catch (e) { if (!navigator.share) prompt('Ссылка на подарок', u); }
});
</script>
</body>
</html>
`;
}
