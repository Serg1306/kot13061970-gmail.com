// Страница «Переходы на сайт» /cifry (2.01.2027, просьба владельца): те же числа, что в админке, без прав модератора.
// Открывается только участникам из STATS_VIEWERS (id анкеты) под своим входом; остальным — обычная «нет такой страницы».
// Здесь только числа: ни анкет, ни переписки, ни платежей.
import { DIRECT, visitStats } from './visits.mjs';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ruDay = d => String(d).split('-').reverse().join('.');

// Понятное имя вместо метки: «vk_doska_tver / clip / registraciya» → «ВК, доска tver».
export function sourceName(src) {
  const [s, m] = String(src).split(' / ');
  if (src === DIRECT) return 'Набрали адрес сами или без метки';
  if (s.startsWith('vk_doska_')) return `ВК, доска ${s.slice(9)}`;
  if (m === 'referral') return `Сайт ${s}`;
  const names = { dzen: 'Дзен', vk: 'ВК, наша страница и сообщество', ok: 'Одноклассники', share: 'Поделились друзья', doska_1000: '1000 досок' };
  return (names[s] || s) + (m === 'dm' ? ', личные приглашения' : '');
}

export function statsPage(db, now = Date.now()) {
  const v = visitStats(db, now), sum = k => v.rows.reduce((n, r) => n + (r[k] || 0), 0);
  const boards = v.rows.filter(r => r.src.startsWith('vk_doska_'));
  const row = (name, r, cls = '') => `<tr${cls}><td>${esc(name)}</td><td>${esc(r.today)}</td><td>${esc(r.week)}</td><td>${esc(r.month)}</td><td>${esc(r.users)}</td></tr>`;
  const total = a => ({ today: a.reduce((n, r) => n + r.today, 0), week: a.reduce((n, r) => n + r.week, 0), month: a.reduce((n, r) => n + r.month, 0), users: a.reduce((n, r) => n + r.users, 0) });
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Переходы на сайт — Любовь в цифрах</title><link rel="icon" href="/icons/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/fonts/fonts.css">
<style>body{margin:0;background:#fbf7f9;color:#1d0d16;font:400 1rem/1.5 "Golos Text",system-ui,sans-serif}main{max-width:820px;margin:0 auto;padding:1.5rem 1rem 3rem}
h1{font-size:1.7rem;line-height:1.2;margin:.5rem 0}p{color:#5d4a54}a{color:#b3204f}.wrap{overflow-x:auto;background:#fff;border:1px solid #ecdfe5;border-radius:16px;margin:1rem 0}
table{border-collapse:collapse;width:100%}th,td{padding:.6rem .8rem;text-align:right;border-bottom:1px solid #f1e7ec}th:first-child,td:first-child{text-align:left}tr:last-child td{border-bottom:0}.sum td{font-weight:700;background:#fdf0f5}</style></head>
<body><main><p><a href="/">← На сайт</a></p><h1>Сколько людей пришло на сайт</h1>
<p>${v.started ? `Счёт идёт с ${esc(ruDay(v.started))}.` : 'Переходов пока нет.'} Роботы, участники с открытым входом и повторные открытия за день не считаются. Регистрации — за те же дни.</p>
<div class="wrap"><table><thead><tr><th>Откуда</th><th>Сегодня</th><th>7 дней</th><th>30 дней</th><th>Регистраций</th></tr></thead><tbody>
${row('Всего', { today: sum('today'), week: sum('week'), month: sum('month'), users: v.newUsers }, ' class="sum"')}
${boards.length ? row('Из них со всех досок ВК', total(boards), ' class="sum"') : ''}
${v.rows.map(r => row(sourceName(r.src), r)).join('\n')}
</tbody></table></div></main></body></html>`;
}
