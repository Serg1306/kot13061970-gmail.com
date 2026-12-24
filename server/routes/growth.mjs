// Привлечение: ссылка «Проверь нас с тобой», приглашения друзей (ref) и счётчик регистраций в городе.
import crypto from 'node:crypto';
import { fail } from '../http.mjs';
import { textFor } from '../langs.mjs';
import { addEvent } from '../model.mjs';

const DAY = 24 * 3600 * 1000;
const PAIR_TTL = 90 * DAY;
const PAIR_RE = /^[A-Za-z0-9_-]{10}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const REF_RE = /^[0-9a-f]{16}$/;
// За каждых трёх приглашённых, заполнивших анкету, — 30 дней VIP; не больше 10 раз.
export const INVITE_STEP = 3;
const INVITE_VIP_DAYS = 30;
const INVITE_MAX_REWARDS = 10;

const REWARD_TEXT = {
  ru: n => `Спасибо, что зовёте друзей! По вашей ссылке зарегистрировались ${n} человек — дарим 30 дней VIP.`,
  en: n => `Thanks for inviting friends! ${n} people joined with your link — enjoy 30 days of VIP.`,
  uk: n => `Дякуємо, що запрошуєте друзів! За вашим посиланням зареєструвалися ${n} людей — даруємо 30 днів VIP.`,
  kk: n => `Достарыңызды шақырғаныңызға рахмет! Сілтемеңіз арқылы ${n} адам тіркелді — 30 күн VIP сыйлаймыз.`,
  uz: n => `Doʻstlaringizni taklif qilganingiz uchun rahmat! Havolangiz orqali ${n} kishi roʻyxatdan oʻtdi — 30 kunlik VIP sovgʻa.`,
  de: n => `Danke, dass du Freunde einlädst! ${n} Personen haben sich über deinen Link registriert — 30 Tage VIP geschenkt.`,
  es: n => `¡Gracias por invitar a tus amigos! ${n} personas se registraron con tu enlace: te regalamos 30 días de VIP.`,
  fr: n => `Merci d’inviter vos amis ! ${n} personnes se sont inscrites avec votre lien : 30 jours de VIP offerts.`,
};

const validDate = s => DATE_RE.test(s) && +s.slice(0, 4) > 1900 && !Number.isNaN(Date.parse(s)) && Date.parse(s) <= Date.now();

// Кто пригласил: код — id существующего пользователя (ссылка вида ?ref=<id>).
export function inviterOf(db, ref) {
  const r = String(ref ?? '').toLowerCase();
  if (!REF_RE.test(r)) return null;
  return db.get('SELECT id FROM users WHERE id = ? AND banned = 0', r)?.id || null;
}

export const invitedCount = (db, userId) =>
  db.get('SELECT COUNT(*) AS n FROM users WHERE ref_by = ? AND consent_at IS NOT NULL AND banned = 0', userId).n;

// Вызывается, когда приглашённый впервые заполнил анкету.
export function rewardInviter(db, invitee) {
  if (!invitee.ref_by || invitee.ref_by === invitee.id) return;
  const inviter = db.get('SELECT id, lang FROM users WHERE id = ? AND banned = 0', invitee.ref_by);
  if (!inviter) return;
  const n = invitedCount(db, inviter.id);
  if (n % INVITE_STEP !== 0 || n / INVITE_STEP > INVITE_MAX_REWARDS) return;
  const now = Date.now();
  db.run('UPDATE users SET vip_until = MAX(vip_until, ?) + ? WHERE id = ?', now, INVITE_VIP_DAYS * DAY, inviter.id);
  addEvent(db, inviter.id, 'system', null, textFor(REWARD_TEXT, inviter.lang)(n));
}

export default function growthRoutes(route) {
  // Сохранить пару дат и получить короткую ссылку: даты не попадают в адрес.
  route('POST', '/api/pair', ({ app, body, ip, user }) => {
    app.limiter.check(`pair:${ip}`, 30, 3600e3);
    const d1 = String(body.d1 ?? ''), d2 = String(body.d2 ?? '');
    if (!validDate(d1) || !validDate(d2)) fail(400, 'invalid', { field: 'date' });
    const now = Date.now();
    app.db.run('DELETE FROM pair_links WHERE created_at < ?', now - PAIR_TTL);
    const id = crypto.randomBytes(8).toString('base64url').slice(0, 10);
    app.db.run('INSERT INTO pair_links (id, d1, d2, from_id, created_at) VALUES (?, ?, ?, ?, ?)', id, d1, d2, user?.id || null, now);
    return { id, ref: user?.id || null };
  }, { auth: 'optional' });

  route('GET', '/api/pair/:id', ({ app, params, ip }) => {
    app.limiter.check(`pairget:${ip}`, 120, 3600e3);
    if (!PAIR_RE.test(params.id)) fail(404, 'not_found');
    const row = app.db.get('SELECT d1, d2, from_id, created_at FROM pair_links WHERE id = ?', params.id);
    if (!row || row.created_at < Date.now() - PAIR_TTL) fail(404, 'not_found');
    return { d1: row.d1, d2: row.d2, ref: row.from_id };
  }, { auth: 'none' });

  // Сколько анкет заполнили в городе за 7 дней — для страниц городов. Только число, без анкет.
  route('GET', '/api/stats/city', ({ app, url, ip }) => {
    app.limiter.check(`citystat:${ip}`, 120, 3600e3);
    const city = String(url.searchParams.get('c') || '').trim().slice(0, 80);
    if (!city) fail(400, 'invalid', { field: 'c' });
    const week = app.db.get(
      'SELECT COUNT(*) AS n FROM users WHERE city = ? AND name IS NOT NULL AND banned = 0 AND consent_at > ?',
      city, Date.now() - 7 * DAY).n;
    return { city, week };
  }, { auth: 'none' });
}
