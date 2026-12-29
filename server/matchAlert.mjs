// «Сообщим, когда появится ваш человек» (17.12.2026). Человек включает подписку (match_alert = 1) —
// например, когда в его городе пока нет подходящих анкет. Раз в час сервер ищет анкеты с фото, появившиеся
// после прошлой проверки, с совместимостью от 85% и подходящим полом, и шлёт письмо и push — не чаще раза
// в сутки на человека. В письме только число новых анкет и лучший процент, без имён и фото других людей.
// Отписка — в настройках или одной ссылкой из письма (подпись HMAC, вход не нужен).
import crypto from 'node:crypto';
import { compatPct } from './compat.mjs';

export const ALERT_MIN = 85;
const DAY = 86400e3;

const ageOf = (birth, now) => {
  const [y, m, d] = String(birth || '').split('-').map(Number);
  if (!y) return 0;
  const t = new Date(now);
  return t.getUTCFullYear() - y - ((t.getUTCMonth() + 1 < m || (t.getUTCMonth() + 1 === m && t.getUTCDate() < d)) ? 1 : 0);
};
// Пол подходит в обе стороны: кого ищу я и кого ищет он(а).
const fits = (me, c) => (me.seek === 'a' || c.g === me.seek) && (c.seek === 'a' || c.seek === me.g);

export const alertKey = (secret, id) => crypto.createHmac('sha256', String(secret)).update(`match-alert:${id}`).digest('base64url').slice(0, 22);
export const alertOffUrl = (app, id) => `${app.config.publicUrl || ''}/api/match-alert/off?u=${encodeURIComponent(id)}&k=${alertKey(app.secret, id)}`;

// Новые подходящие анкеты для человека: появились (анкета или первое фото) после since.
export function newMatchesFor(db, me, since, now = Date.now()) {
  const cands = db.all(`SELECT u.* FROM users u
    WHERE u.id <> ? AND u.name IS NOT NULL AND u.banned = 0 AND u.hidden IS NOT 1 AND u.birth IS NOT NULL
      AND EXISTS (SELECT 1 FROM photos p WHERE p.user_id = u.id AND p.status = 'approved')
      AND (u.created_at > ? OR (SELECT MIN(p.created_at) FROM photos p WHERE p.user_id = u.id AND p.status = 'approved') > ?)
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id = ? AND b.to_id = u.id) OR (b.from_id = u.id AND b.to_id = ?))`,
  me.id, since, since, me.id, me.id);
  const out = [];
  for (const c of cands) {
    if (!fits(me, c) || ageOf(c.birth, now) < 18) continue;
    const pct = compatPct(me.birth, c.birth);
    if (pct != null && pct >= ALERT_MIN) out.push({ id: c.id, pct, sameCity: Boolean(me.city && c.city === me.city) });
  }
  return out.sort((a, b) => b.pct - a.pct);
}

// Один проход по всем подписанным. Возвращает, скольким отправлено.
export async function runMatchAlerts(app, now = Date.now()) {
  const { db, mailer, push, log, config } = app;
  const subs = db.all(`SELECT * FROM users WHERE match_alert = 1 AND banned = 0 AND name IS NOT NULL AND birth IS NOT NULL
    AND COALESCE(match_alert_sent, 0) <= ?`, now - DAY);
  let sent = 0;
  for (const me of subs) {
    const since = me.match_alert_at || me.created_at;
    const found = newMatchesFor(db, me, since, now);
    // Проверили — сдвигаем отметку, даже если никого нет: в следующий раз ищем только новое.
    if (!found.length) { db.run('UPDATE users SET match_alert_at = ? WHERE id = ?', now, me.id); continue; }
    db.run('UPDATE users SET match_alert_at = ?, match_alert_sent = ? WHERE id = ?', now, now, me.id);
    const vars = { n: found.length, best: found[0].pct, city: found.filter(f => f.sameCity).length, url: `${config.publicUrl || ''}/?go=search`, off: alertOffUrl(app, me.id) };
    if (me.email?.includes('@')) await mailer.send(me.email, 'matchAlert', me.lang, vars).catch(e => log.warn(`письмо о совпадениях: ${e.message}`));
    if (push.publicKey && me.notify_push) {
      for (const sub of db.all('SELECT * FROM push_subs WHERE user_id = ?', me.id)) {
        const st = await push.send(sub, ['ru', 'kk', 'uz'].includes(me.lang) ? { title: 'Появились подходящие анкеты', body: `Новых анкет с совместимостью от ${ALERT_MIN}%: ${found.length}`, url: '/?go=search' } : { title: 'New matching profiles', body: `New profiles with ${ALERT_MIN}%+ compatibility: ${found.length}`, url: '/?go=search' }).catch(() => 0);
        if (st === 404 || st === 410) db.run('DELETE FROM push_subs WHERE endpoint = ?', sub.endpoint);
      }
    }
    sent++;
  }
  return sent;
}
