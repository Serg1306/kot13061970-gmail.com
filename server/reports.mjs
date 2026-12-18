// Все платные разборы в одном месте: какие товары — разборы, сколько дат нужно, как называется и чем строится.
// Новые разборы добавляйте сюда (и в CATALOG в tkassa.mjs) — оплата, /api/report*, страница /razbor/ и письмо
// берут список отсюда.
import { birthReport } from './birthReport.mjs';
import { friendReport } from './friendReport.mjs';
import { lifeReport } from './lifeReport.mjs';
import { pairReport } from './pairReport.mjs';

// kind — для клиента (showReport), two — нужны две даты (pair_a и pair_b), title — заголовок страницы и письма.
export const REPORTS = {
  birth_report: { kind: 'birth', two: false, title: 'Разбор по дате рождения', build: o => birthReport(o.pair_a) },
  life_report: { kind: 'life', two: false, title: 'Деньги, быт и удачные периоды', build: o => lifeReport(o.pair_a) },
  pair_report: { kind: 'pair', two: true, title: 'Полный разбор пары', build: o => pairReport(o.pair_a, o.pair_b) },
  friend_report: { kind: 'friend', two: true, title: 'Разбор совместимости друзей', build: o => friendReport(o.pair_a, o.pair_b) },
  friend_full_report: { kind: 'friend_full', two: true, title: 'Полный разбор друзей: дружба и работа', build: o => friendReport(o.pair_a, o.pair_b, { full: true }) },
};
export const isReport = product => Object.hasOwn(REPORTS, product || '');
// Для SQL: product IN (…). Имена товаров — константы, не ввод пользователя.
export const REPORT_IN = `product IN (${Object.keys(REPORTS).map(k => `'${k}'`).join(', ')})`;
// Заказ разбора полон: есть первая дата, а для разборов на двоих — и вторая.
export const orderComplete = o => Boolean(o && isReport(o.product) && o.pair_a && (!REPORTS[o.product].two || o.pair_b));
export const buildReport = o => REPORTS[o.product].build(o);
// Разбор, купленный из анкеты человека (partner_id): его дату рождения покупатель не видит — в анкетах
// показываем только возраст и знак. Наружу (API, страница, письмо) разбор отдаётся без второй даты.
export const hidesPartner = o => Boolean(o && o.partner_id);
export function publicReport(o) {
  const rep = buildReport(o);
  return hidesPartner(o) ? { ...rep, b: null, partnerHidden: true } : rep;
}
