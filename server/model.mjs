// Общие правила: как отдавать анкеты, кто кого видит, кто кому может писать.
import crypto from 'node:crypto';
import { detailsOut } from './options.mjs';
import { compatPct, maskedCompat, zodiacIndex } from './compat.mjs';

export const SUPPORT = 'support';
export const DAY = 24 * 3600 * 1000;
export const ONLINE_MS = 10 * 60 * 1000;
export const FREE_LIKES = 30;
export const BOOST_COST = 50;
export const GIFTS = { rose: 10, coffee: 15, heart: 20, bear: 40, star: 50 };

export const newUserId = () => crypto.randomBytes(8).toString('hex');
export const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
// «Полный доступ» (users.full_access) выдаёт администратор: все возможности VIP без покупки, без значка VIP.
export const isVip = (u, now = Date.now()) => Boolean(u && (u.vip_until > now || u.full_access));
export const uploadSrc = file => `/uploads/${file}`;

// Начало текущих суток по Москве (UTC+3) — с него считается дневной лимит симпатий.
export function dayStartMsk(now = Date.now()) {
  const off = 3 * 3600 * 1000;
  return Math.floor((now + off) / DAY) * DAY - off;
}

export const walletOf = u => ({ coins: u.coins, vipUntil: u.vip_until, boostUntil: u.boost_until, ...(u.full_access ? { full: true } : {}) });

export function userOut(u) {
  if (!u || !u.name) return null;
  const vip = isVip(u);
  return {
    id: u.id, email: u.email, name: u.name, birth: u.birth, g: u.g, seek: u.seek, city: u.city, about: u.about,
    lang: u.lang, verified: u.verify_status === 'approved', verifyStatus: u.verify_status,
    hideAge: Boolean(u.hide_age) && vip, invisible: Boolean(u.invisible) && vip, hidden: Boolean(u.hidden),
    notifyEmail: Boolean(u.notify_email), notifyPush: Boolean(u.notify_push), matchAlert: Boolean(u.match_alert), weekly: Boolean(u.weekly), writePolicy: writePolicy(u),
    consentAt: u.consent_at, consentPublicAt: u.consent_public_at ?? null, consentVersion: u.consent_version ?? null,
    createdAt: u.created_at, ...detailsOut(u),
  };
}

export const photoOut = p => ({ id: p.id, src: uploadSrc(p.file), status: p.status });
export const myPhotos = (db, userId) => db.all('SELECT * FROM photos WHERE user_id = ? ORDER BY pos, id', userId).map(photoOut);

export function messageOut(m) {
  const o = { id: m.id, from: m.from_id, to: m.to_id, t: m.t, kind: m.kind, read: Boolean(m.read), st: m.read ? 'read' : m.delivered ? 'delivered' : 'sent' };
  if (m.text != null) o.text = m.text;
  if (m.src) o.src = uploadSrc(m.src);
  if (m.dur != null) o.dur = m.dur;
  if (m.spam) o.spam = true;
  if (m.reply_to) o.reply = { id: m.reply_to, from: m.reply_from, text: m.reply_text || '' };
  return o;
}

// Кто лайкнул и кто заходил — видно только с VIP, остальным событие приходит без who.
export function eventOut(e, viewerVip) {
  const o = { id: e.id, t: e.t, kind: e.kind };
  if (e.who && (viewerVip || !['like', 'visit'].includes(e.kind))) o.who = e.who;
  if (e.text) o.text = e.text;
  return o;
}

export function addEvent(db, userId, kind, who = null, text = null) {
  db.run('INSERT INTO events (user_id, t, kind, who, text) VALUES (?, ?, ?, ?, ?)', userId, Date.now(), kind, who, text);
}

// Заблокирован ли кто-то из двоих другим.
export const blockedEither = (db, a, b) =>
  Boolean(db.get('SELECT 1 FROM blocks WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)', a, b, b, a));

// «Скрыть анкету» (бесплатно, 29.12.2026): скрытую анкету видят только те, с кем человек уже связан —
// переписка, дружба или взаимная симпатия. Остальным её нет нигде: в поиске, на главной, в подборах.
const TIED = `(EXISTS (SELECT 1 FROM messages m WHERE (m.from_id = :me AND m.to_id = u.id) OR (m.from_id = u.id AND m.to_id = :me))
    OR EXISTS (SELECT 1 FROM friends f WHERE f.status = 'ok' AND ((f.from_id = :me AND f.to_id = u.id) OR (f.from_id = u.id AND f.to_id = :me)))
    OR EXISTS (SELECT 1 FROM likes l JOIN likes r ON r.from_id = l.to_id AND r.to_id = l.from_id WHERE l.from_id = :me AND l.to_id = u.id))`;
export const SHOWN = `(u.hidden IS NOT 1 OR ${TIED})`;
const shownTo = (db, meId, id) => Boolean(db.get(`SELECT 1 FROM users u WHERE u.id = :id AND ${SHOWN}`, { id, me: meId }));

// Анкета другого человека, если её можно видеть, иначе null.
export function visibleUser(db, me, id) {
  if (typeof id !== 'string' || id === me.id || id === SUPPORT) return null;
  const u = db.get('SELECT * FROM users WHERE id = ?', id);
  if (!u || !u.name || u.banned || blockedEither(db, me.id, id)) return null;
  if (u.hidden && !shownTo(db, me.id, id)) return null;
  return u;
}

// Набор id, которые для меня скрыты (блокировки в обе стороны, баны, незаполненные и скрытые анкеты).
export function hiddenIds(db, meId) {
  const rows = db.all(`SELECT to_id AS id FROM blocks WHERE from_id = :me
    UNION SELECT from_id FROM blocks WHERE to_id = :me
    UNION SELECT id FROM users WHERE banned = 1 OR name IS NULL
    UNION SELECT u.id FROM users u WHERE u.hidden = 1 AND u.id <> :me AND NOT ${TIED}`, { me: meId });
  return new Set(rows.map(r => r.id));
}

export const mutual = (db, a, b) =>
  Boolean(db.get('SELECT 1 FROM likes l JOIN likes r ON r.from_id = l.to_id AND r.to_id = l.from_id WHERE l.from_id = ? AND l.to_id = ?', a, b));
export const areFriends = (db, a, b) =>
  Boolean(db.get("SELECT 1 FROM friends WHERE status = 'ok' AND ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?))", a, b, b, a));
const wroteTo = (db, from, to) => Boolean(db.get('SELECT 1 FROM messages WHERE from_id = ? AND to_id = ? LIMIT 1', from, to));

// Кто может мне писать (настройка пользователя): все (по обычным правилам), только при взаимной симпатии,
// или VIP без взаимности — только при совместимости от 70%.
export const WRITE_POLICIES = ['all', 'mutual', 'compat70'];
export const COMPAT_MIN = 70;
export const writePolicy = u => (WRITE_POLICIES.includes(u?.write_policy) ? u.write_policy : 'all');

// Писать (и звонить) можно: при взаимной симпатии, друзьям, в ответ тому, кто написал первым, и в поддержку.
// С VIP — и без взаимности, если получатель это разрешил в настройке «Кто может мне писать».
export function canTalk(db, me, otherId) {
  return talkBlock(db, me, otherId) === null;
}
// Почему нельзя писать: null — можно, 'not_allowed' — общие правила, 'policy_mutual' / 'policy_compat' — настройка получателя.
export function talkBlock(db, me, otherId) {
  if (otherId === SUPPORT) return null;
  const other = visibleUser(db, me, otherId);
  if (!other) return 'not_allowed';
  if (mutual(db, me.id, otherId) || areFriends(db, me.id, otherId) || wroteTo(db, otherId, me.id)) return null;
  // Писать можно любому, кто не закрыл личку настройкой «Кто может мне писать» (раньше без взаимности писал только VIP).
  const policy = writePolicy(other);
  if (policy === 'mutual') return 'policy_mutual';
  if (policy === 'compat70' && !((compatPct(me.birth, other.birth) ?? 0) >= COMPAT_MIN)) return 'policy_compat';
  return null;
}

// Новые знакомства через сообщения: без VIP — не больше NEW_CHATS_FREE людей в сутки, кому пишем первым (защита от рассылок).
export const NEW_CHATS_FREE = 15;
export const newChatsToday = (db, meId, now = Date.now()) => db.get(
  `SELECT COUNT(DISTINCT m.to_id) AS n FROM messages m WHERE m.from_id = ? AND m.t >= ?
     AND NOT EXISTS (SELECT 1 FROM messages o WHERE o.from_id = m.from_id AND o.to_id = m.to_id AND o.t < ?)
     AND NOT EXISTS (SELECT 1 FROM messages r WHERE r.from_id = m.to_id AND r.to_id = m.from_id)`,
  meId, dayStartMsk(now), dayStartMsk(now)).n;
export const isNewChat = (db, meId, otherId) => !mutual(db, meId, otherId) && !areFriends(db, meId, otherId)
  && !wroteTo(db, meId, otherId) && !wroteTo(db, otherId, meId);

// Звонить нельзя незнакомым: только при взаимной симпатии, друзьям и тому, кто сам написал (писать — можно любому).
export const mayCall = (db, me, otherId) => talkBlock(db, me, otherId) === null
  && (mutual(db, me.id, otherId) || areFriends(db, me.id, otherId) || wroteTo(db, otherId, me.id));

// Анкеты для показа другим: только одобренные фото, подарки, VIP/поднятие/онлайн.
export function peopleOut(db, users, viewerId, now = Date.now()) {
  if (!users.length) return [];
  const ids = users.map(u => u.id);
  const marks = ids.map(() => '?').join(',');
  const photos = db.all(`SELECT user_id, file, face FROM photos WHERE status = 'approved' AND user_id IN (${marks}) ORDER BY pos, id`, ...ids);
  const gifts = db.all(`SELECT from_id, to_id, kind FROM gifts WHERE to_id IN (${marks}) ORDER BY t DESC`, ...ids);
  const media = new Map(), giftMap = new Map();
  for (const p of photos) (media.get(p.user_id) || media.set(p.user_id, []).get(p.user_id)).push({ type: 'photo', src: uploadSrc(p.file), ...(p.face === 0 ? { noFace: true } : {}) });
  for (const g of gifts) {
    const list = giftMap.get(g.to_id) || giftMap.set(g.to_id, []).get(g.to_id);
    list.push(g.from_id && g.from_id === viewerId ? { kind: g.kind, from: g.from_id } : { kind: g.kind });
  }
  // Скрытый возраст (VIP): дату рождения браузеру не отдаём, проценты для смотрящего считаем здесь.
  const hides = u => Boolean(u.hide_age) && isVip(u, now);
  const mine = viewerId && users.some(hides) ? db.get('SELECT birth FROM users WHERE id = ?', viewerId)?.birth : null;
  return users.map(u => {
    const vip = isVip(u, now);
    return {
      id: u.id, name: u.name, ...(hides(u) ? { z: zodiacIndex(u.birth), ...(mine ? { hres: maskedCompat(mine, u.birth) } : {}) } : { birth: u.birth }), g: u.g, city: u.city, about: u.about,
      verified: u.verify_status === 'approved', hideAge: Boolean(u.hide_age) && vip, vip: u.vip_until > now,
      boosted: u.boost_until > now,
      online: !(u.invisible && vip) && now - u.last_seen < ONLINE_MS,
      writes: writePolicy(u),
      media: media.get(u.id) || [], gifts: giftMap.get(u.id) || [], ...detailsOut(u),
    };
  });
}

export function friendsOf(db, meId) {
  const rows = db.all('SELECT from_id, to_id, status FROM friends WHERE from_id = :me OR to_id = :me', { me: meId });
  const hidden = hiddenIds(db, meId);
  const out = { list: [], in: [], out: [] };
  for (const r of rows) {
    const other = r.from_id === meId ? r.to_id : r.from_id;
    if (hidden.has(other)) continue;
    if (r.status === 'ok') out.list.push(other);
    else if (r.from_id === meId) out.out.push(other);
    else out.in.push(other);
  }
  return out;
}

export const likesToday = (db, meId, now = Date.now()) =>
  db.get('SELECT COUNT(*) AS n FROM likes WHERE from_id = ? AND t >= ?', meId, dayStartMsk(now)).n;
