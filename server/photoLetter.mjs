// Одно письмо «Добавьте фото» тем, кто зарегистрировался без фото (решение владельца 23.12.2026).
// Получатели: анкета заполнена, фото нет, письма от сайта включены, не заблокирован, такого письма ещё не было.
// Запуск на сервере (от пользователя lyubov, чтобы файлы базы остались его):
//   cd /opt/lyubov && runuser -u lyubov -- node --no-warnings server/photoLetter.mjs          — только показать число
//   cd /opt/lyubov && runuser -u lyubov -- node --no-warnings server/photoLetter.mjs --send   — отправить
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const mailKey = (secret, id) => crypto.createHmac('sha256', String(secret)).update(`mail-off:${id}`).digest('base64url').slice(0, 22);
export const mailOffUrl = (app, id) => `${app.config.publicUrl || ''}/api/mail/off?u=${encodeURIComponent(id)}&k=${mailKey(app.secret, id)}`;

export const photoLetterList = db => db.all(`SELECT id, email, name, lang FROM users u
  WHERE banned = 0 AND name IS NOT NULL AND notify_email = 1 AND email LIKE '%_@_%' AND photo_letter_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM photos p WHERE p.user_id = u.id) ORDER BY created_at`);

export async function sendPhotoLetters(app, { pause = 1500 } = {}) {
  const { db, mailer, config } = app;
  let sent = 0, failed = 0;
  for (const u of photoLetterList(db)) {
    // Отметка ставится до отправки: при сбое человек не получит второе письмо.
    db.run('UPDATE users SET photo_letter_at = ? WHERE id = ?', Date.now(), u.id);
    try {
      await mailer.send(u.email, 'photoLetter', u.lang, { name: u.name, url: `${config.publicUrl || ''}/?go=search`, off: mailOffUrl(app, u.id) });
      sent++; failed = 0;
    } catch (e) {
      app.log.warn(`письмо о фото: ${e.message}`);
      if (++failed >= 3) { app.log.warn('Три ошибки подряд — остановился.'); break; }
    }
    if (pause) await new Promise(r => setTimeout(r, pause));
  }
  return sent;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { loadDotEnv } = await import('./env.mjs');
  loadDotEnv(path.join(root, '.env'));
  const { loadConfig } = await import('./config.mjs');
  const { openDb } = await import('./db.mjs');
  const { createMailer } = await import('./mail.mjs');
  const { loadSecret } = await import('./pd.mjs');
  const config = loadConfig(process.env), db = openDb(path.join(config.dataDir, 'lvc.sqlite'));
  const app = { config, db, log: console, mailer: createMailer(config, console), secret: loadSecret(config.dataDir) };
  const n = photoLetterList(db).length;
  console.log(`Получателей: ${n}`);
  if (!process.argv.includes('--send')) console.log('Ничего не отправлено. Для отправки добавьте --send.');
  else if (!config.smtp) console.log('Почта на сервере не настроена — не отправляю.');
  else console.log(`Отправлено писем: ${await sendPhotoLetters(app)}`);
  db.close();
}
