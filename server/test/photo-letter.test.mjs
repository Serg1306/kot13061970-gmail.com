import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { renderMail } from '../mail.mjs';
import { mailOffUrl, photoLetterList, sendPhotoLetters } from '../photoLetter.mjs';
import { JPEG, startServer } from './helpers.mjs';

let srv;
before(async () => { srv = await startServer(); });
after(() => srv.close());

test('письмо о фото: только без фото и с включёнными письмами, один раз, отписка ссылкой', async () => {
  const a = await srv.user('ph-a@example.ru', { name: 'Анна' });
  const b = await srv.user('ph-b@example.ru'); await b.post('/api/photos', { dataUrl: JPEG });
  const c = await srv.user('ph-c@example.ru'); await c.put('/api/settings', { notifyEmail: false });
  const d = await srv.user('ph-d@example.ru'); srv.app.db.run('UPDATE users SET banned = 1 WHERE id = ?', d.id);
  await srv.client().login('ph-e@example.ru');   // анкета не заполнена
  assert.deepEqual(photoLetterList(srv.app.db).map(u => u.id), [a.id]);
  assert.equal(await sendPhotoLetters(srv.app, { pause: 0 }), 1);
  assert.equal(await sendPhotoLetters(srv.app, { pause: 0 }), 0);
  const m = srv.app.mailer.outbox.filter(x => x.kind === 'photoLetter');
  assert.equal(m.length, 1);
  assert.equal(m[0].to, 'ph-a@example.ru');

  assert.equal((await fetch(`${srv.base}/api/mail/off?u=${a.id}&k=${'x'.repeat(22)}`)).status, 400);
  const off = new URL(mailOffUrl(srv.app, a.id), 'http://x');
  assert.equal((await fetch(srv.base + off.pathname + off.search)).status, 200);
  assert.equal(srv.app.db.get('SELECT notify_email FROM users WHERE id = ?', a.id).notify_email, 0);
});

test('письмо о фото есть на всех языках', () => {
  for (const l of ['ru', 'en', 'kk', 'uz', 'de', 'es', 'fr']) {
    const m = renderMail('photoLetter', l, { name: 'Анна', url: 'https://x/', off: 'https://x/off' });
    assert.ok(m.subject && JSON.stringify(m).includes('Анна') && JSON.stringify(m).includes('https://x/off'), l);
  }
});
