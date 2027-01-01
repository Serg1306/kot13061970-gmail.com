// База данных SQLite (встроенный модуль node:sqlite, без внешних библиотек).
// Все запросы — подготовленные выражения, они кэшируются по тексту SQL.
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT, birth TEXT, g TEXT, seek TEXT, city TEXT,
  about TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'ru',
  verify_status TEXT NOT NULL DEFAULT 'none',
  verify_file TEXT, verify_gesture TEXT, verify_at INTEGER,
  hide_age INTEGER NOT NULL DEFAULT 0,
  invisible INTEGER NOT NULL DEFAULT 0,
  notify_email INTEGER NOT NULL DEFAULT 1,
  notify_push INTEGER NOT NULL DEFAULT 1,
  consent_at INTEGER,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 0,
  vip_until INTEGER NOT NULL DEFAULT 0,
  boost_until INTEGER NOT NULL DEFAULT 0,
  banned INTEGER NOT NULL DEFAULT 0,
  last_email_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'ru',
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  status TEXT NOT NULL,
  pos INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS photos_user ON photos(user_id, pos);
CREATE INDEX IF NOT EXISTS photos_status ON photos(status);
CREATE TABLE IF NOT EXISTS likes (
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  t INTEGER NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE INDEX IF NOT EXISTS likes_to ON likes(to_id);
CREATE TABLE IF NOT EXISTS passes (
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  t INTEGER NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE TABLE IF NOT EXISTS visits (
  viewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  t INTEGER NOT NULL,
  PRIMARY KEY (viewer_id, owner_id)
);
CREATE INDEX IF NOT EXISTS visits_owner ON visits(owner_id, t);
CREATE TABLE IF NOT EXISTS friends (
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  t INTEGER NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE INDEX IF NOT EXISTS friends_to ON friends(to_id);
CREATE TABLE IF NOT EXISTS blocks (
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  t INTEGER NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE INDEX IF NOT EXISTS blocks_to ON blocks(to_id);
-- from_id/to_id могут быть "support", поэтому без внешних ключей: удаление делается вручную.
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  t INTEGER NOT NULL,
  kind TEXT NOT NULL,
  text TEXT, src TEXT, dur INTEGER,
  read INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS messages_to ON messages(to_id, t);
CREATE INDEX IF NOT EXISTS messages_from ON messages(from_id, t);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  t INTEGER NOT NULL,
  kind TEXT NOT NULL,
  who TEXT REFERENCES users(id) ON DELETE CASCADE,
  text TEXT
);
CREATE INDEX IF NOT EXISTS events_user ON events(user_id, t);
CREATE TABLE IF NOT EXISTS signals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  t INTEGER NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS signals_to ON signals(to_id, t);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  t INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
);
CREATE INDEX IF NOT EXISTS reports_status ON reports(status);
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  t INTEGER NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  img TEXT
);
CREATE INDEX IF NOT EXISTS posts_t ON posts(t);
CREATE TABLE IF NOT EXISTS post_likes (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS gifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  t INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS gifts_to ON gifts(to_id);
-- Заказы Т-Кассы: номер заказа (OrderId) привязан к пользователю, начисление ровно один раз (status new → paid).
CREATE TABLE IF NOT EXISTS orders (
  inv_id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  product TEXT NOT NULL,
  price REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS push_user ON push_subs(user_id);
-- Журнал уничтожения персональных данных (приказ Роскомнадзора № 179 от 28.10.2022).
-- Сам человек здесь не хранится: только обезличенная ссылка и замаскированная почта.
CREATE TABLE IF NOT EXISTS pd_destruction (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  subject_ref TEXT NOT NULL,
  email_masked TEXT NOT NULL,
  categories TEXT NOT NULL,
  reason TEXT NOT NULL,
  method TEXT NOT NULL,
  operator TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS pd_destruction_at ON pd_destruction(at);
-- Вход через VK ID и Яндекс ID: постоянный ID человека у провайдера → аккаунт.
CREATE TABLE IF NOT EXISTS oauth_ids (
  provider TEXT NOT NULL,
  sub TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (provider, sub)
);
CREATE INDEX IF NOT EXISTS oauth_user ON oauth_ids(user_id);
-- Подарочные сертификаты (server/gifts.mjs): код создаётся с заказом (unpaid), после оплаты — new, после активации — used.
CREATE TABLE IF NOT EXISTS gift_codes (
  code TEXT PRIMARY KEY,
  inv_id TEXT NOT NULL,
  product TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  expires INTEGER,
  redeemed_at INTEGER,
  redeemed_inv TEXT,
  redeemed_user TEXT
);
CREATE INDEX IF NOT EXISTS gift_codes_inv ON gift_codes(inv_id);
-- «Пара недели» (server/weekly.mjs): кто с кем и за какие среды подбор уже прошёл.
CREATE TABLE IF NOT EXISTS weekly_pairs (
  week TEXT NOT NULL,
  a_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pct INTEGER NOT NULL,
  t INTEGER NOT NULL,
  PRIMARY KEY (week, a_id)
);
CREATE INDEX IF NOT EXISTS weekly_pairs_b ON weekly_pairs(b_id, t);
CREATE TABLE IF NOT EXISTS weekly_runs (week TEXT PRIMARY KEY, t INTEGER NOT NULL);
-- Переходы на сайт по меткам ссылок: только число за день, без данных о людях (server/visits.mjs).
CREATE TABLE IF NOT EXISTS link_hits (
  day TEXT NOT NULL,
  src TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, src)
);
-- Почты удалённых забаненных (только HMAC-хэш), чтобы они не могли зарегистрироваться снова. Хранятся 3 года.
CREATE TABLE IF NOT EXISTS banned_emails (
  email_hash TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  at INTEGER NOT NULL
);
`;

// Колонки, добавленные после первого выпуска: в старой базе их создаём через ALTER TABLE.
const COLUMNS = {
  users: { receipt_email: 'TEXT', consent_public_at: 'INTEGER', consent_version: 'TEXT', consent_ip: 'TEXT', ban_reason: 'TEXT', goal: 'TEXT', interests: 'TEXT', height: 'INTEGER', kids: 'TEXT', smoke: 'TEXT', src: 'TEXT', marital: 'TEXT', body: 'TEXT', drink: 'TEXT', edu: 'TEXT', home: 'TEXT', income: 'TEXT', job: 'TEXT', langs: 'TEXT', ref_by: 'TEXT', ref_paid: 'INTEGER', write_policy: 'TEXT', avatar_done: 'INTEGER', full_access: 'INTEGER', match_alert: 'INTEGER', match_alert_at: 'INTEGER', match_alert_sent: 'INTEGER', weekly: 'INTEGER', photo_letter_at: 'INTEGER' },
  messages: { spam: 'INTEGER', reply_to: 'INTEGER', reply_from: 'TEXT', reply_text: 'TEXT', delivered: 'INTEGER', upd: 'INTEGER' },
  photos: { checked: 'INTEGER', face: 'INTEGER', drawn: 'INTEGER' },
  orders: { confirmed_at: 'INTEGER', refunded_at: 'INTEGER', refund_note: 'TEXT', last_checked_at: 'INTEGER', payment_id: 'TEXT', pair_a: 'TEXT', pair_b: 'TEXT', guest_key: 'TEXT', guest_email: 'TEXT', partner_id: 'TEXT' },
};

function migrate(raw) {
  for (const [table, cols] of Object.entries(COLUMNS)) {
    const have = new Set(raw.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name));
    for (const [name, type] of Object.entries(cols)) {
      if (have.has(name)) continue;
      raw.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
      // Модерация фото стала последующей: всё, что уже было решено, считаем просмотренным.
      // Галочки доставки появились позже: всё, что уже было, считаем доставленным.
      if (table === 'messages' && name === 'delivered') raw.exec('UPDATE messages SET delivered = 1');
      if (table === 'photos' && name === 'checked') raw.exec("UPDATE photos SET checked = 1 WHERE status <> 'pending'");
    }
  }
  // Фото публикуются сразу (решение владельца 24.11.2026). Оставшиеся «на модерации» одобряем,
  // а в админке они остаются в списке «Новые фото» (checked пустой), чтобы их можно было удалить.
  raw.exec("UPDATE photos SET status = 'approved' WHERE status = 'pending'");
}

export function openDb(file) {
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
  raw.exec(SCHEMA);
  migrate(raw);
  const cache = new Map();
  const stmt = sql => {
    let s = cache.get(sql);
    if (!s) { s = raw.prepare(sql); cache.set(sql, s); }
    return s;
  };
  let depth = 0;
  return {
    raw,
    get: (sql, ...p) => stmt(sql).get(...p),
    all: (sql, ...p) => stmt(sql).all(...p),
    run: (sql, ...p) => stmt(sql).run(...p),
    // Транзакция; вложенный вызов просто выполняется внутри внешней.
    tx(fn) {
      if (depth > 0) return fn();
      raw.exec('BEGIN IMMEDIATE');
      depth++;
      try {
        const r = fn();
        raw.exec('COMMIT');
        return r;
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
    close: () => raw.close(),
  };
}
