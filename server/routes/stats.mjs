// Открытая статистика для страниц сайта: только числа, без анкет.
import { fail } from '../http.mjs';

const WEEK = 7 * 24 * 3600 * 1000;

export default function statsRoutes(route) {
  // Сколько анкет заполнили в городе за 7 дней — страницы городов показывают число от 3.
  route('GET', '/api/stats/city', ({ app, url, ip }) => {
    app.limiter.check(`citystat:${ip}`, 120, 3600e3);
    const city = String(url.searchParams.get('c') || '').trim().slice(0, 80);
    if (!city) fail(400, 'invalid', { field: 'c' });
    const week = app.db.get(
      'SELECT COUNT(*) AS n FROM users WHERE city = ? AND name IS NOT NULL AND banned = 0 AND hidden IS NOT 1 AND consent_at > ?',
      city, Date.now() - WEEK).n;
    return { city, week };
  }, { auth: 'none' });
}
