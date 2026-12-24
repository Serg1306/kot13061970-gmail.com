// Купленный разбор отдельной страницей: /razbor/<номер заказа>/<ключ>. Постоянная ссылка без входа на сайт —
// она приходит на почту после оплаты и открывается на любом устройстве. Кнопка «Скачать PDF» открывает печать
// браузера (там «Сохранить как PDF»), «Скачать файлом» отдаёт ту же страницу файлом .html (?download=1),
// который открывается без интернета. Шрифты в файле системные, чтобы он не зависел от сайта.
import crypto from 'node:crypto';
import { REPORTS, REPORT_IN, publicReport, orderComplete } from './reports.mjs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dots = iso => String(iso || '').split('-').reverse().join('.');

export const reportPath = order => `/razbor/${encodeURIComponent(order.inv_id)}/${encodeURIComponent(order.guest_key)}`;

// Ключ доступа к разбору. У заказов, купленных после входа, его не было — создаём при первом запросе.
export function ensureReportKey(db, order) {
  if (order.guest_key) return order.guest_key;
  const key = crypto.randomBytes(18).toString('base64url');
  db.run('UPDATE orders SET guest_key = ? WHERE inv_id = ? AND guest_key IS NULL', key, order.inv_id);
  return db.get('SELECT guest_key FROM orders WHERE inv_id = ?', order.inv_id).guest_key;
}

// Заказ по номеру и ключу: null, если ключ неверный или это не разбор.
export function findReportOrder(db, inv, key) {
  const o = db.get(`SELECT * FROM orders WHERE inv_id = ? AND ${REPORT_IN}`, String(inv || ''));
  const k = String(key || '');
  if (!orderComplete(o) || !o.guest_key || k.length !== o.guest_key.length || !crypto.timingSafeEqual(Buffer.from(k), Buffer.from(o.guest_key))) return null;
  return o;
}

export function reportPage(order, { base = '', download = false } = {}) {
  const R = REPORTS[order.product];
  const rep = publicReport(order);
  const title = R.title;
  const pair = R.two;
  const dates = pair ? `${dots(rep.a)} + ${rep.partnerHidden ? 'дата партнёра скрыта' : dots(rep.b)}` : dots(rep.birth);
  const friend = R.kind === 'friend' || R.kind === 'friend_full';
  const top = friend
    ? `<div class="top"><span class="big">${rep.friend}%</span><span>в дружбе${rep.work != null ? `<br><b>${rep.work}%</b> в работе` : ''}</span><span>Вы: ${esc(rep.you.glyph)} ${esc(rep.you.sign)}, ${esc(rep.you.animal)}, число ${rep.you.num}<br>Друг: ${esc(rep.partner.glyph)} ${esc(rep.partner.sign)}, ${esc(rep.partner.animal)}, число ${rep.partner.num}</span></div>`
    : pair
    ? `<div class="top"><span class="big">${rep.total}%</span><span>${esc(rep.you.glyph)} ${esc(rep.you.sign)}, ${esc(rep.you.animal)}, число ${rep.you.num}<br>${esc(rep.partner.glyph)} ${esc(rep.partner.sign)}, ${esc(rep.partner.animal)}, число ${rep.partner.num}</span></div>`
    : `<div class="top"><span class="big">${rep.num}</span><span>${esc(rep.glyph)} ${esc(rep.sign)}, ${esc(rep.animal)}<br>Аркан ${rep.arcanum}, ${esc(rep.arcName)}</span></div>`;
  const sec = x => `<section id="s-${esc(x.key)}"><h2>${esc(x.title)}</h2>${(x.paras || []).map(t => `<p>${esc(t)}</p>`).join('')}${x.text ? `<p>${esc(x.text)}</p>` : ''}
<ul>${(x.items || []).map(i => `<li><b>${esc(i.title)}.</b> ${esc(i.text)}</li>`).join('')}</ul></section>`;
  const toc = `<nav class="toc">${rep.sections.map((x, i) => `<a href="#s-${esc(x.key)}">${i + 1}. ${esc(x.title)}</a>`).join('')}</nav>`;
  const self = `${String(base).replace(/\/$/, '')}${reportPath(order)}`;
  const tools = download ? '' : `<div class="tools no-print">
<button type="button" id="pdf">Скачать PDF</button>
<a class="ghost" href="${esc(reportPath(order))}?download=1" download>Скачать файлом</a>
<button type="button" class="ghost" id="copy">Скопировать ссылку</button>
</div>
<p class="hint no-print">«Скачать PDF» открывает печать: выберите «Сохранить как PDF» (на телефоне — «Поделиться» → «Печать» или «Сохранить в Файлы»). Эта страница — ваша постоянная ссылка на разбор, она же пришла на почту.</p>`;
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#170b12">
<title>${esc(title)} · ${esc(dates)} · Любовь в цифрах</title>
${download ? '' : '<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/fonts/fonts.css">'}
<style>
:root{--ink:#2a0c13;--muted:#6b4650;--rose:#d42a64;--line:#f0d9df;--f:"Golos Text","Segoe UI",Roboto,Arial,system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0;background:#fbf3f1;color:var(--ink);font:400 16px/1.6 var(--f)}
.wrap{max-width:820px;margin:0 auto;padding:24px 18px 48px}
header{display:flex;justify-content:space-between;align-items:baseline;gap:12px;border-bottom:2px solid var(--rose);padding-bottom:10px;margin-bottom:18px}
.logo{font-weight:700;font-size:20px;color:var(--rose);text-decoration:none}.dates{color:var(--muted);font-size:14px}
h1{font-size:clamp(26px,6vw,36px);line-height:1.1;margin:6px 0 4px}
.top{display:flex;gap:16px;align-items:center;margin:14px 0 18px;padding:14px 16px;border-radius:16px;background:#fff;box-shadow:inset 0 0 0 1px var(--line)}
.big{font-size:48px;font-weight:700;line-height:1;color:var(--rose)}
.tools{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0}
.tools button,.tools a{appearance:none;border:0;border-radius:999px;padding:13px 20px;font:600 15px/1 var(--f);background:var(--rose);color:#fff;text-decoration:none;cursor:pointer}
.tools .ghost{background:#fff;color:var(--rose);box-shadow:inset 0 0 0 2px var(--rose)}
.hint{font-size:13px;color:var(--muted);margin:4px 0 18px}
.toc{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px 16px;margin:0 0 20px;padding:12px 16px;border-radius:14px;background:#fff;box-shadow:inset 0 0 0 1px var(--line);font-size:14px}
.toc a{color:var(--ink);text-decoration:none}.toc a:hover{color:var(--rose)}
section{margin:0 0 22px;break-inside:auto}h2{font-size:21px;margin:22px 0 8px;color:var(--rose);break-after:avoid}
ul{margin:8px 0 0;padding-left:20px}li{margin:0 0 7px}p{margin:0 0 9px}
footer{margin-top:30px;padding-top:12px;border-top:1px solid var(--line);color:var(--muted);font-size:13px}
footer a{color:inherit}
@media print{body{background:#fff;font-size:12pt}.no-print{display:none!important}.wrap{max-width:none;padding:0}.top,.toc{box-shadow:none;border:1px solid var(--line)}a{color:inherit}}
@page{margin:16mm 14mm}
</style>${download ? '' : '<link rel="stylesheet" href="/stranicy.css?v=1">'}
</head>
<body>
<div class="wrap">
<header><a class="logo" href="${esc(String(base).replace(/\/$/, '') || '/')}/"><b>Любовь</b> <i>в цифрах</i></a><span class="dates">Заказ № ${esc(order.inv_id)}</span></header>
<h1>${esc(title)}</h1>
<div class="dates">${friend ? 'Ваша дата и дата друга' : pair ? 'Ваша дата и дата партнёра' : 'Дата рождения'}: ${esc(dates)}</div>
${top}
${tools}
${toc}
${rep.sections.map(sec).join('\n')}
<footer><p>Ссылка на этот разбор: <a href="${esc(self)}">${esc(self)}</a></p>
<p>Расчёт носит развлекательный характер. ООО «ЦИФРА И РЕШЕНИЕ», ИНН 6684050640.</p></footer>
</div>
${download ? '' : `<script>
document.getElementById('pdf').addEventListener('click', function () { window.print(); });
if (/[?&]print=1/.test(location.search)) { history.replaceState(null, '', location.pathname); setTimeout(function () { window.print(); }, 400); }
document.getElementById('copy').addEventListener('click', async function () {
  var u = location.origin + location.pathname;
  try { await navigator.clipboard.writeText(u); this.textContent = 'Ссылка скопирована'; } catch (e) { prompt('Ссылка на разбор', u); }
});
</script>`}
</body>
</html>
`;
}
