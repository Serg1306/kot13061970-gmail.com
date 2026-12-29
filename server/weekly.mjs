// «Пара недели» (23.12.2026): каждую среду в 17:00 по Москве сервер подбирает участникам по одному человеку —
// самому совместимому из тех, кто тоже участвует. Участие — по желанию (users.weekly = 1).
// Приём Date Drop и Ditto: общий день собирает людей на сайте одновременно, даже когда анкет ещё мало.
// Условия: анкета с фото, 18+, заходил за последние 30 дней, пол подходит обоим, разница в возрасте до 12 лет,
// нет блокировок и отказов, раньше парой недели не были и ещё не переписывались. В письме — без имени и фото другого человека.
import crypto from 'node:crypto';
import { compatPct } from './compat.mjs';
import { textFor } from './langs.mjs';
import { addEvent } from './model.mjs';

const HOUR = 3600e3, DAY = 24 * HOUR, MSK = 3 * HOUR;
export const WEEK_DAY = 3, WEEK_HOUR = 17;      // среда, 17:00 МСК
const LAST_HOUR = 22;                           // если сервер был выключен, догоняем до 22:00, ночью не пишем
const MAX_AGE_GAP = 12, ACTIVE_DAYS = 30, KEEP = 40, CITY_BONUS = 15;

const TEXT = {
  ru: { event: 'Ваша пара недели готова: она в поиске, в блоке «Пара недели».', title: 'Ваша пара недели готова', body: p => `Совместимость ${p}%. Посмотрите, кто это.` },
  en: { event: 'Your match of the week is ready: see “Match of the week” in Search.', title: 'Your match of the week is ready', body: p => `${p}% compatibility. See who it is.` },
  kk: { event: 'Аптаның жұбы дайын: іздеудегі «Аптаның жұбы» бөлімін қараңыз.', title: 'Аптаның жұбы дайын', body: p => `Үйлесімділік ${p}%. Кім екенін көріңіз.` },
  uz: { event: 'Hafta juftligingiz tayyor: qidiruvdagi «Hafta juftligi» boʻlimiga qarang.', title: 'Hafta juftligingiz tayyor', body: p => `Moslik ${p}%. Kim ekanini koʻring.` },
  de: { event: 'Dein Match der Woche ist da: Du findest es in der Suche unter „Match der Woche“.', title: 'Dein Match der Woche ist da', body: p => `${p} % Kompatibilität. Schau, wer es ist.` },
  es: { event: 'Tu pareja de la semana está lista: está en la búsqueda, en «Pareja de la semana».', title: 'Tu pareja de la semana está lista', body: p => `Compatibilidad del ${p} %. Mira quién es.` },
  fr: { event: 'Votre match de la semaine est prêt : il est dans la recherche, rubrique « Match de la semaine ».', title: 'Votre match de la semaine est prêt', body: p => `Compatibilité ${p} %. Découvrez qui c’est.` },
};

export const weeklyKey = (secret, id) => crypto.createHmac('sha256', String(secret)).update(`weekly:${id}`).digest('base64url').slice(0, 22);
export const weeklyOffUrl = (app, id) => `${app.config.publicUrl || ''}/api/weekly/off?u=${encodeURIComponent(id)}&k=${weeklyKey(app.secret, id)}`;

// Дата среды (по Москве), если сейчас время подбора, иначе null.
export function weekDue(now = Date.now()) {
  const d = new Date(now + MSK);
  return d.getUTCDay() === WEEK_DAY && d.getUTCHours() >= WEEK_HOUR && d.getUTCHours() < LAST_HOUR ? d.toISOString().slice(0, 10) : null;
}

const age = (birth, now) => {
  const [y, m, d] = String(birth).split('-').map(Number), t = new Date(now + MSK);
  return t.getUTCFullYear() - y - ((t.getUTCMonth() + 1 < m || (t.getUTCMonth() + 1 === m && t.getUTCDate() < d)) ? 1 : 0);
};
const wants = (a, b) => a.seek === 'a' || a.seek === b.g;
const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// Пары на неделю: [{ a, b, pct }], каждый человек — не больше чем в одной.
export async function makePairs(db, now = Date.now()) {
  const people = db.all(`SELECT u.id, u.birth, u.g, u.seek, u.city,
      (SELECT p.face FROM photos p WHERE p.user_id = u.id AND p.status = 'approved' ORDER BY p.pos, p.id LIMIT 1) AS face FROM users u
    WHERE u.weekly = 1 AND u.banned = 0 AND u.hidden IS NOT 1 AND u.name IS NOT NULL AND u.birth IS NOT NULL AND u.last_seen > ?
      AND EXISTS (SELECT 1 FROM photos p WHERE p.user_id = u.id AND p.status = 'approved')`, now - ACTIVE_DAYS * DAY)
    .map(u => ({ ...u, age: age(u.birth, now) })).filter(u => u.age >= 18);
  const no = new Set();
  for (const sql of ['SELECT from_id AS a, to_id AS b FROM blocks', 'SELECT from_id AS a, to_id AS b FROM passes',
    'SELECT DISTINCT from_id AS a, to_id AS b FROM messages', 'SELECT a_id AS a, b_id AS b FROM weekly_pairs']) {
    for (const r of db.all(sql)) no.add(key(r.a, r.b));
  }
  // Сначала пары, где у обоих на главном фото лицо; анкеты без лица участвуют, но идут следом (решение владельца 23.12.2026).
  const order = (x, y) => x.nf - y.nf || y.w - x.w;
  const edges = [];
  for (let i = 0; i < people.length; i++) {
    const a = people[i], mine = [];
    for (let j = i + 1; j < people.length; j++) {
      const b = people[j];
      if (!wants(a, b) || !wants(b, a) || Math.abs(a.age - b.age) > MAX_AGE_GAP || no.has(key(a.id, b.id))) continue;
      const pct = compatPct(a.birth, b.birth);
      if (pct != null) mine.push({ a: a.id, b: b.id, pct, nf: (a.face === 0) + (b.face === 0), w: pct + (a.city && a.city === b.city ? CITY_BONUS : 0) });
    }
    mine.sort(order);
    edges.push(...mine.slice(0, KEEP));
    // Не держим сервер: между людьми отдаём очередь другим запросам.
    await new Promise(r => setImmediate(r));
  }
  edges.sort(order);
  const used = new Set(), out = [];
  for (const { a, b, pct } of edges) {
    if (used.has(a) || used.has(b)) continue;
    used.add(a); used.add(b); out.push({ a, b, pct });
  }
  return out;
}

// Раз в неделю: вызывается часто, но за одну среду срабатывает один раз. Возвращает число пар.
export async function runWeekly(app, now = Date.now()) {
  const { db, mailer, push, log, config } = app;
  const week = weekDue(now);
  if (!week || db.get('SELECT 1 FROM weekly_runs WHERE week = ?', week)) return 0;
  db.run('INSERT INTO weekly_runs (week, t) VALUES (?, ?)', week, now);
  let pairs;
  try { pairs = await makePairs(db, now); } catch (e) { db.run('DELETE FROM weekly_runs WHERE week = ?', week); throw e; }
  let made = 0;
  for (const p of pairs) {
    // Пока считали, человек мог удалить аккаунт или выйти из подбора.
    const both = [p.a, p.b].map(id => db.get('SELECT * FROM users WHERE id = ? AND banned = 0 AND weekly = 1 AND hidden IS NOT 1', id));
    if (both.some(u => !u)) continue;
    db.tx(() => {
      db.run('INSERT INTO weekly_pairs (week, a_id, b_id, pct, t) VALUES (?, ?, ?, ?, ?)', week, p.a, p.b, p.pct, now);
      for (const u of both) addEvent(db, u.id, 'system', null, textFor(TEXT, u.lang).event);
    });
    made++;
    for (const u of both) {
      const T = textFor(TEXT, u.lang), url = '/?go=search';
      if (u.email?.includes('@')) await mailer.send(u.email, 'weekly', u.lang, { pct: p.pct, url: `${config.publicUrl || ''}${url}`, off: weeklyOffUrl(app, u.id) }).catch(e => log.warn(`письмо «Пара недели»: ${e.message}`));
      if (!push.publicKey || !u.notify_push) continue;
      for (const sub of db.all('SELECT * FROM push_subs WHERE user_id = ?', u.id)) {
        const st = await push.send(sub, { title: T.title, body: T.body(p.pct), url }).catch(() => 0);
        if (st === 404 || st === 410) db.run('DELETE FROM push_subs WHERE endpoint = ?', sub.endpoint);
      }
    }
  }
  return made;
}

// Для кабинета: пара этой недели (7 дней после подбора), пока другой человек виден.
export function weeklyPair(db, id, now = Date.now()) {
  const r = db.get(`SELECT a_id, b_id, pct FROM weekly_pairs WHERE (a_id = ? OR b_id = ?) AND t > ? ORDER BY t DESC LIMIT 1`, id, id, now - 7 * DAY);
  if (!r) return null;
  const other = r.a_id === id ? r.b_id : r.a_id;
  const ok = db.get(`SELECT 1 FROM users WHERE id = ? AND banned = 0 AND name IS NOT NULL AND hidden IS NOT 1
    AND NOT EXISTS (SELECT 1 FROM blocks WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?))`, other, id, other, other, id);
  return ok ? { id: other, pct: r.pct } : null;
}
