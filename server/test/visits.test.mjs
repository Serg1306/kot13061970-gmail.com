import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { createVisits, mskDay, visitStats } from '../visits.mjs';
import { ADMIN, startServer } from './helpers.mjs';

let srv;
before(async () => { srv = await startServer(); });
after(() => srv.close());

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const open = (url, headers = {}) => new Promise((ok, no) => {
  const r = http.get(srv.base + url, { headers: { 'user-agent': CHROME, 'sec-fetch-mode': 'navigate', accept: 'text/html', 'accept-language': 'ru', ...headers } }, res => { res.resume(); res.on('end', () => ok(res.statusCode)); });
  r.on('error', no);
});
const hits = src => srv.app.db.get('SELECT SUM(hits) AS n FROM link_hits WHERE src = ?', src).n || 0;
const DOSKA = '/?utm_source=vk_doska_tver&utm_medium=clip&utm_campaign=registraciya&erid=x';
const LABEL = 'vk_doska_tver / clip / registraciya';

test('переход с доски считается один раз в день на человека', async () => {
  assert.equal(await open(DOSKA), 200);
  assert.equal(await open(DOSKA), 200);
  assert.equal(hits(LABEL), 1);
  await open(DOSKA, { 'user-agent': CHROME.replace('143', '142') });
  assert.equal(hits(LABEL), 2);
});

test('роботы, файлы, запросы сайта, участники и предзагрузка не считаются', async () => {
  const q = '?utm_source=robot';
  await open('/' + q, { 'user-agent': 'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)' });
  await open('/' + q, { 'user-agent': 'Mozilla/5.0 (compatible; vkShare; +http://vk.com/dev/Share)' });
  await open('/' + q, { 'sec-fetch-mode': 'cors' });
  await open('/' + q, { 'sec-purpose': 'prefetch' });
  await open('/' + q, { cookie: 'lvc_s=' + 'a'.repeat(43) });
  await open('/app.js' + q);
  await open('/api/config' + q);
  assert.equal(hits('robot'), 0);
  await open('/' + q, { 'user-agent': CHROME + ' YaBrowser/25.1' });
  assert.equal(hits('robot'), 1);
});

test('без меток: сайт, с которого пришли; переход внутри сайта не считается', async () => {
  await open('/calc', { referer: 'https://yandex.ru/search?text=secret' });
  assert.equal(hits('yandex.ru / referral'), 1);
  const before = srv.app.db.get('SELECT SUM(hits) AS n FROM link_hits').n;
  await open('/calc', { referer: srv.base + '/', host: new URL(srv.base).host });
  assert.equal(srv.app.db.get('SELECT SUM(hits) AS n FROM link_hits').n, before);
});

test('в базе только день, метка и число', () => {
  assert.deepEqual(srv.app.db.all('PRAGMA table_info(link_hits)').map(c => c.name), ['day', 'src', 'hits']);
  assert.ok(!JSON.stringify(srv.app.db.all('SELECT * FROM link_hits')).includes('127.0.0.1'));
});

test('новый день считается отдельно, старые записи удаляются', () => {
  const { db } = srv.app, v = createVisits(db), now = Date.now();
  const req = { method: 'GET', socket: {}, headers: { 'user-agent': CHROME, 'sec-fetch-mode': 'navigate' } }, url = new URL('http://x/?utm_source=den');
  db.run('INSERT INTO link_hits (day, src, hits) VALUES (?, ?, 5)', mskDay(now - 500 * 864e5), 'staroe');
  assert.equal(v.track(req, url, { now }), true);
  assert.equal(v.track(req, url, { now }), false);
  assert.equal(v.track(req, url, { now: now + 864e5 }), true);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM link_hits WHERE src = 'staroe'").n, 0);
  db.run("DELETE FROM link_hits WHERE src = 'den'");
});

test('админка: переходы рядом с регистрациями, посторонним не видны', async () => {
  const c = srv.client();
  const s = await c.post('/api/auth/start', { email: 'tver@example.ru' });
  await c.post('/api/auth/verify', { email: 'tver@example.ru', code: s.body.devCode, src: { s: 'vk_doska_tver', m: 'clip', c: 'registraciya' } });
  assert.equal((await c.get('/api/admin/queue')).status, 403);
  const admin = srv.client(); await admin.login(ADMIN);
  const row = (await admin.get('/api/admin/queue')).body.stats.visits.rows.find(r => r.src === LABEL);
  assert.deepEqual({ today: row.today, week: row.week, month: row.month, users: row.users }, { today: 2, week: 2, month: 2, users: 1 });
  assert.ok(visitStats(srv.app.db).started);
});

test('страница /cifry: только участнику из списка, остальным её нет', async () => {
  const u = await srv.user('vladelets@example.ru'), other = await srv.user('chuzhoy@example.ru');
  assert.equal((await u.get('/cifry')).status, 404);
  srv.app.config.statsViewers.add(u.id);
  const r = await u.get('/cifry');
  assert.equal(r.status, 200);
  assert.match(r.text, /ВК, доска tver/);
  assert.ok(!/@example\.ru/.test(r.text));
  assert.match(r.headers.get('cache-control'), /no-store/);
  assert.equal((await other.get('/cifry')).status, 404);
  assert.equal((await srv.client().get('/cifry')).status, 404);
  assert.equal((await u.get('/api/admin/queue')).status, 403);
  srv.app.config.statsViewers.delete(u.id);
});

test('регистрации до начала счёта в таблицу не попадают', () => {
  const { db } = srv.app, now = Date.now();
  db.run('UPDATE users SET created_at = ? WHERE email = ?', now - 3 * 864e5, 'tver@example.ru');
  assert.equal(visitStats(db, now).rows.find(r => r.src === LABEL).users, 0);
});
