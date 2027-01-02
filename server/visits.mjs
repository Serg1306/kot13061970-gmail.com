// Переходы на сайт по меткам ссылок (1.01.2027, решение владельца): сколько людей открыли ссылку с каждой доски.
// Метрика видит только разрешивших cookie, поэтому считаем на сервере. Хранится одно число: день, метка, сколько переходов —
// без имён, адресов, IP и cookie. Чтобы обновление страницы не считалось дважды, отпечаток посетителя держим в памяти до конца дня.
import crypto from 'node:crypto';
import path from 'node:path';
import { clientIp } from './http.mjs';
import { adSource } from './routes/auth.mjs';

const BOT = /bot|crawl|spider|slurp|preview|scan|monitor|check|fetch|curl|wget|python|java\/|okhttp|go-http|axios|node|headless|lighthouse|vkshare|facebookexternalhit|whatsapp|telegram|yandex(?!browser|search)|ia_archiver/i;
const SKIP = /^\/(api|uploads|admin|cifry|razbor|podarok|vk)(\/|\.|$)/;
const DAY = 864e5, MSK = 3 * 3600e3, KEEP = 400, MAX_LABELS = 300;
export const DIRECT = 'без метки';

export const mskDay = t => new Date(t + MSK).toISOString().slice(0, 10);

// Метка перехода: utm из ссылки; без них — сайт, с которого пришли; иначе «без метки». null — переход внутри сайта.
export function visitLabel(url, referer, host) {
  const q = url.searchParams;
  const utm = adSource({ s: q.get('utm_source') || '', m: q.get('utm_medium') || '', c: q.get('utm_campaign') || '' });
  if (utm && q.get('utm_source')) return utm;
  let from = '';
  try { from = referer ? new URL(referer).hostname.toLowerCase().replace(/^www\./, '') : ''; } catch { from = ''; }
  if (!from) return DIRECT;
  if (from === String(host || '').toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '')) return null;
  return adSource({ s: from, m: 'referral' }) || DIRECT;
}

// Похоже ли на человека, который открыл страницу в браузере.
export function isPerson(req, url) {
  const h = req.headers, ua = String(h['user-agent'] || '');
  if (req.method !== 'GET' || !ua || BOT.test(ua) || SKIP.test(url.pathname)) return false;
  const ext = path.extname(url.pathname);
  if (ext && ext !== '.html') return false;
  if (/prefetch|prerender/i.test(`${h.purpose || ''} ${h['sec-purpose'] || ''}`)) return false;
  if (h['sec-fetch-mode']) return h['sec-fetch-mode'] === 'navigate';
  return /text\/html/.test(h.accept || '') && !!h['accept-language'];
}

export function createVisits(db) {
  const salt = crypto.randomBytes(16);
  let day = '', seen = new Set();
  return {
    // member — открыл вошедший участник: его не считаем, он на сайте уже не новый.
    track(req, url, { member = false, now = Date.now() } = {}) {
      if (member || !isPerson(req, url)) return false;
      const label = visitLabel(url, req.headers.referer, req.headers.host);
      if (!label) return false;
      const d = mskDay(now);
      if (d !== day) { day = d; seen = new Set(); db.run('DELETE FROM link_hits WHERE day < ?', mskDay(now - KEEP * DAY)); }
      const key = crypto.createHash('sha256').update(salt).update(`${clientIp(req)}|${req.headers['user-agent']}|${label}`).digest('base64');
      if (seen.has(key)) return false;
      if (seen.size < 200000) seen.add(key);
      // Чужой мусор в метках не должен раздувать таблицу.
      if (!db.get('SELECT 1 AS x FROM link_hits WHERE day = ? AND src = ?', d, label)
        && db.get('SELECT COUNT(*) AS n FROM link_hits WHERE day = ?', d).n >= MAX_LABELS) return false;
      db.run('INSERT INTO link_hits (day, src, hits) VALUES (?, ?, 1) ON CONFLICT(day, src) DO UPDATE SET hits = hits + 1', d, label);
      return true;
    },
  };
}

// Для «Статистики» в админке: переходы и регистрации по каждой метке за 30 дней.
export function visitStats(db, now = Date.now()) {
  const today = mskDay(now), week = mskDay(now - 6 * DAY), month = mskDay(now - 29 * DAY);
  const started = db.get('SELECT MIN(day) AS d FROM link_hits').d || null;
  // Регистрации — за те же дни, что и переходы: до начала счёта их сравнивать не с чем.
  const since = Date.parse((started && started > month ? started : month) + 'T00:00:00Z') - MSK;
  return {
    started,
    newUsers: db.get('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', since).n,
    rows: db.all(`SELECT src, SUM(CASE WHEN day = :today THEN hits ELSE 0 END) AS today, SUM(CASE WHEN day >= :week THEN hits ELSE 0 END) AS week, SUM(hits) AS month,
        (SELECT COUNT(*) FROM users u WHERE COALESCE(u.src, :direct) = l.src AND u.created_at >= :since) AS users
      FROM link_hits l WHERE day >= :month GROUP BY src ORDER BY month DESC, src LIMIT 100`, { today, week, month, since, direct: DIRECT }),
  };
}
