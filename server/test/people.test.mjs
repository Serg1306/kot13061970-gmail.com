import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN, FAKE_IMG, JPEG, PNG, setCoins, setVip, startServer } from './helpers.mjs';

let srv, admin;
before(async () => {
  srv = await startServer();
  admin = srv.client();
  await admin.login(ADMIN);
});
after(() => srv.close());

const person = async (c, id) => (await c.get('/api/people')).body.people.find(p => p.id === id);

test('фото: загрузка, проверка типа, лимит, порядок, удаление, последующая модерация', async () => {
  const a = await srv.user('photos@example.ru');
  const b = await srv.user('viewer@example.ru');
  assert.equal((await a.post('/api/photos', { dataUrl: FAKE_IMG })).body.error, 'bad_image');
  assert.equal((await a.post('/api/photos', { dataUrl: 'data:text/html;base64,PGh0bWw+' })).body.error, 'bad_image');
  const big = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(4.5 * 1024 * 1024)]).toString('base64');
  assert.equal((await a.post('/api/photos', { dataUrl: big })).status, 413);

  let photos;
  for (let i = 0; i < 10; i++) photos = (await a.post('/api/photos', { dataUrl: i % 2 ? PNG : JPEG })).body.photos;
  assert.equal(photos.length, 10);
  assert.ok(photos.every(p => p.status === 'approved' && /^\/uploads\/[a-f0-9]{32}\.(jpg|png)$/.test(p.src)));
  assert.equal((await a.post('/api/photos', { dataUrl: JPEG })).body.error, 'too_many');

  // Файл отдаётся с правильным типом.
  const file = await fetch(srv.base + photos[1].src);
  assert.equal(file.headers.get('content-type'), 'image/png');

  const ids = photos.map(p => p.id);
  const reordered = (await a.put('/api/photos/order', { ids: [ids[3], ids[0]] })).body.photos;
  assert.deepEqual(reordered.slice(0, 3).map(p => p.id), [ids[3], ids[0], ids[1]]);

  const afterDel = (await a.del(`/api/photos/${ids[9]}`)).body.photos;
  assert.equal(afterDel.length, 9);
  assert.equal((await fetch(srv.base + photos[9].src)).status, 404);
  assert.equal((await b.del(`/api/photos/${ids[0]}`)).status, 404);

  // Фото видны сразу и попадают в «Новые фото» админки; «Удалить с сайта» скрывает фото, «Оставить» убирает из списка.
  assert.equal((await person(b, a.id)).media.length, 9);
  let queue = await admin.get('/api/admin/queue');
  assert.equal(queue.status, 200);
  assert.ok(queue.body.photos.some(p => p.id === ids[3]));
  assert.equal((await b.get('/api/admin/queue')).status, 403);
  await admin.post('/api/admin/photo', { id: ids[3], approve: true });
  await admin.post('/api/admin/photo', { id: ids[0], approve: false });
  queue = (await admin.get('/api/admin/queue')).body;
  assert.ok(!queue.photos.some(p => p.id === ids[3] || p.id === ids[0]));
  assert.ok(queue.photos.some(p => p.id === ids[1]));
  const media = (await person(b, a.id)).media;
  assert.equal(media.length, 8);
  assert.equal(media[0].src, reordered[0].src);
  assert.ok(!media.some(m => m.src === reordered[1].src));
  const mine = (await a.get('/api/me')).body.photos;
  assert.equal(mine[0].status, 'approved');
  assert.equal(mine[1].status, 'rejected');

  // Гостям без входа тоже видны только одобренные фото.
  const guest = await srv.client().get('/api/people');
  assert.equal(guest.status, 200);
  assert.deepEqual(guest.body.people.find(p => p.id === a.id).media, media);
});

test('обновление базы: фото «на модерации» одобряются, решённые раньше не попадают в «Новые фото»', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { DatabaseSync } = await import('node:sqlite');
  const { openDb } = await import('../db.mjs');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lvc-mig-')), 'old.db');
  // Старая база: таблица фото без колонки checked.
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE photos (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, file TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', pos INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)`);
  old.exec("INSERT INTO photos (user_id, file, status, created_at) VALUES ('u', 'a.jpg', 'pending', 1), ('u', 'b.jpg', 'approved', 1), ('u', 'c.jpg', 'rejected', 1)");
  old.close();
  const db = openDb(file);
  try {
    assert.deepEqual(db.all('SELECT file, status, checked FROM photos ORDER BY id').map(r => ({ ...r })), [
      { file: 'a.jpg', status: 'approved', checked: null },
      { file: 'b.jpg', status: 'approved', checked: 1 },
      { file: 'c.jpg', status: 'rejected', checked: 1 },
    ]);
  } finally { db.raw.close(); }
});

test('список людей скрывает заблокированных и забаненных, визиты и гости', async () => {
  const me = await srv.user('me@example.ru');
  const x = await srv.user('x@example.ru', { name: 'Икс' });
  const y = await srv.user('y@example.ru', { name: 'Игрек' });
  const z = await srv.user('z@example.ru', { name: 'Зет' });
  let people = (await me.get('/api/people')).body.people;
  assert.ok(!people.some(p => p.id === me.id));
  assert.ok([x, y, z].every(u => people.some(p => p.id === u.id)));
  const px = people.find(p => p.id === x.id);
  assert.equal(px.online, true);
  assert.equal(px.email, undefined);

  await me.post('/api/block', { id: x.id });
  await y.post('/api/block', { id: me.id });
  srv.app.db.run('UPDATE users SET banned = 1 WHERE id = ?', z.id);
  people = (await me.get('/api/people')).body.people;
  assert.ok(![x, y, z].some(u => people.some(p => p.id === u.id)));
  assert.equal((await me.get(`/api/people/${x.id}`)).status, 404);
  assert.equal((await me.get(`/api/people/${y.id}`)).status, 404);
  assert.equal((await me.get(`/api/people/${z.id}`)).status, 404);
  assert.equal((await me.post('/api/like', { id: y.id })).status, 404);
  assert.deepEqual((await me.get('/api/state')).body.blocked, [x.id]);
  // Забаненный не может пользоваться сайтом.
  assert.equal((await z.get('/api/people/' + me.id)).body.error, 'banned');
  await me.post('/api/unblock', { id: x.id });
  assert.equal((await me.get(`/api/people/${x.id}`)).status, 200);

  // Визит: событие владельцу, гость виден только с VIP.
  const xs = await x.get('/api/state');
  assert.equal(xs.body.guestsCount, 1);
  assert.deepEqual(xs.body.guests, []);
  const visit = xs.body.events.find(e => e.kind === 'visit');
  assert.ok(visit && visit.who === undefined);
  setVip(srv.app, x.id);
  const xs2 = await x.get('/api/state');
  assert.equal(xs2.body.guests[0].id, me.id);
  assert.equal(xs2.body.events.find(e => e.kind === 'visit').who, me.id);
  // Повторный визит в течение часа не записывается.
  await me.get(`/api/people/${x.id}`);
  assert.equal((await x.get('/api/state')).body.events.filter(e => e.kind === 'visit').length, 1);
});

test('симпатии: лимит 30 в день, взаимность и события', async () => {
  const a = await srv.user('liker@example.ru');
  const targets = [];
  for (let i = 0; i < 31; i++) {
    const id = `t${String(i).padStart(3, "0")}`;
    srv.app.db.run("INSERT INTO users (id, email, name, birth, g, seek, city, created_at) VALUES (?, ?, 'Т', '1990-01-01', 'm', 'a', 'Тула', ?)", id, `t${i}@x.ru`, Date.now());
    targets.push(id);
  }
  for (let i = 0; i < 30; i++) assert.equal((await a.post('/api/like', { id: targets[i] })).status, 200);
  const limit = await a.post('/api/like', { id: targets[30] });
  assert.equal(limit.body.error, 'limit');
  assert.equal((await a.get('/api/state')).body.likesToday, 30);
  setVip(srv.app, a.id);
  assert.equal((await a.post('/api/like', { id: targets[30] })).status, 200);

  const b = await srv.user('likee@example.ru');
  const c = await srv.user('third@example.ru');
  const first = await b.post('/api/like', { id: c.id });
  assert.equal(first.body.match, false);
  const cState = await c.get('/api/state');
  assert.equal(cState.body.admirersCount, 1);
  assert.deepEqual(cState.body.admirers, []);
  const likeEv = cState.body.events.find(e => e.kind === 'like');
  assert.ok(likeEv && likeEv.who === undefined);

  const second = await c.post('/api/like', { id: b.id });
  assert.equal(second.body.match, true);
  for (const u of [b, c]) {
    const st = (await u.get('/api/state')).body;
    assert.deepEqual(st.matches, [u === b ? c.id : b.id]);
    assert.ok(st.events.some(e => e.kind === 'match' && e.who === (u === b ? c.id : b.id)));
  }
  // Письмо о взаимной симпатии (почта не настроена — письмо в outbox).
  assert.ok(srv.app.mailer.outbox.some(m => m.to === 'likee@example.ru' && m.kind === 'match'));

  await a.post('/api/pass', { id: b.id });
  assert.ok((await a.get('/api/state')).body.passes.includes(b.id));
});

test('настройки: невидимка и скрытие возраста только с VIP', async () => {
  const a = await srv.user('settings@example.ru');
  assert.equal((await a.put('/api/settings', { invisible: true })).body.error, 'vip_required');
  assert.equal((await a.put('/api/settings', { hideAge: true })).body.error, 'vip_required');
  const r = await a.put('/api/settings', { notifyEmail: false, lang: 'en' });
  assert.equal(r.body.user.notifyEmail, false);
  assert.equal(r.body.user.lang, 'en');
  assert.equal((await a.put('/api/settings', { lang: 'kk' })).body.user.lang, 'kk');
  assert.equal((await a.put('/api/settings', { lang: 'xx' })).body.error, 'invalid');
  await a.put('/api/settings', { lang: 'en' });
  setVip(srv.app, a.id);
  const v = await a.put('/api/settings', { invisible: true, hideAge: true });
  assert.equal(v.body.user.invisible, true);
  assert.equal(v.body.user.hideAge, true);

  // Невидимка не оставляет визитов, но остаётся в списке.
  const b = await srv.user('watched@example.ru');
  await a.get(`/api/people/${b.id}`);
  assert.equal((await b.get('/api/state')).body.guestsCount, 0);
  const p = await person(b, a.id);
  assert.equal(p.hideAge, true);
  assert.equal(p.online, false);
});

test('монеты: поднятие анкеты и подарки', async () => {
  const a = await srv.user('rich@example.ru');
  const b = await srv.user('gifted@example.ru');
  assert.equal((await a.post('/api/boost')).body.error, 'no_coins');
  setCoins(srv.app, a.id, 100);
  const boost = await a.post('/api/boost');
  assert.equal(boost.body.wallet.coins, 50);
  assert.ok(boost.body.wallet.boostUntil > Date.now() + 23 * 3600e3);
  const people = (await b.get('/api/people')).body.people;
  assert.equal(people[0].id, a.id);
  assert.equal(people[0].boosted, true);

  assert.equal((await a.post('/api/gift', { to: b.id, kind: 'diamond' })).body.field, 'kind');
  const g = await a.post('/api/gift', { to: b.id, kind: 'bear' });
  assert.equal(g.body.wallet.coins, 10);
  assert.equal((await a.post('/api/gift', { to: b.id, kind: 'star' })).body.error, 'no_coins');
  assert.equal((await a.post('/api/gift', { to: b.id, kind: 'rose' })).body.wallet.coins, 0);
  const ev = (await b.get('/api/state')).body.events.find(e => e.kind === 'gift');
  assert.equal(ev.who, a.id);
  const pb = await person(a, b.id);
  assert.deepEqual(pb.gifts.map(x => x.kind).sort(), ['bear', 'rose']);
  assert.equal(pb.gifts[0].from, a.id);
});

test('подробности анкеты: цель, интересы, рост, дети, курение', async () => {
  const a = await srv.user('details@example.ru', { goal: 'rel', interests: ['Кино', 'Горы', 'Кино', '<b>x</b>'], height: 172, kids: 'want', smoke: 'no' });
  const b = await srv.user('details-viewer@example.ru', { g: 'm' });
  const me = (await a.get('/api/me')).body.user;
  assert.equal(me.goal, 'rel');
  assert.deepEqual(me.interests, ['Кино', 'Горы']);
  assert.equal(me.height, 172);
  const seen = await person(b, a.id);
  assert.deepEqual([seen.goal, seen.kids, seen.smoke, seen.height], ['rel', 'want', 'no', 172]);
  assert.deepEqual(seen.interests, ['Кино', 'Горы']);
  // неизвестные значения не сохраняются, а запрос без этих полей их не стирает
  const base = { name: 'Тест', birth: '1990-05-01', g: 'f', seek: 'a', city: 'Москва', about: '' };
  await a.put('/api/profile', base);
  assert.equal((await a.get('/api/me')).body.user.goal, 'rel');
  await a.put('/api/profile', { ...base, goal: 'hack', height: 999, kids: 'x', smoke: '', interests: 'Кино' });
  const cleared = (await a.get('/api/me')).body.user;
  assert.deepEqual([cleared.goal, cleared.height, cleared.kids, cleared.smoke, cleared.interests], [null, null, null, null, []]);
  // выгрузка данных содержит подробности анкеты
  await a.put('/api/profile', { ...base, goal: 'friends' });
  assert.equal((await a.get('/api/account/export')).body.profile.goal, 'friends');
});

test('подробности анкеты как на Mamba: семья, телосложение, алкоголь, образование, жильё, доход, работа, языки', async () => {
  const a = await srv.user('mamba@example.ru', {
    goal: 'flirt', marital: 'divorced', body: 'athletic', drink: 'social', edu: 'higher', home: 'own', income: 'middle',
    job: '  Инженер-<строитель>  ', langs: ['ru', 'en', 'ru', 'xx', 'de', 'fr', 'es', 'it'],
  });
  const b = await srv.user('mamba-viewer@example.ru', { g: 'm' });
  const seen = await person(b, a.id);
  assert.deepEqual([seen.goal, seen.marital, seen.body, seen.drink, seen.edu, seen.home, seen.income],
    ['flirt', 'divorced', 'athletic', 'social', 'higher', 'own', 'middle']);
  assert.equal(seen.job, 'Инженер-строитель');
  assert.deepEqual(seen.langs, ['ru', 'en', 'de', 'fr', 'es']);
  const base = { name: 'Тест', birth: '1990-05-01', g: 'f', seek: 'a', city: 'Москва', about: '' };
  await a.put('/api/profile', { ...base, marital: 'hack', job: '', langs: 'ru' });
  const me = (await a.get('/api/me')).body.user;
  assert.deepEqual([me.marital, me.job, me.langs, me.body], [null, null, [], null]);
  assert.equal((await a.get('/api/account/export')).body.profile.langs.length, 0);
});

test('гость видит всех, как и вошедший: анкеты с фото первыми, без согласия на показ — нет', async () => {
  const withPhoto = await srv.user('guest-photo@example.ru', { name: 'С фото' });
  const noPhoto = await srv.user('guest-nophoto@example.ru', { name: 'Без фото' });
  await withPhoto.post('/api/photos', { dataUrl: JPEG });
  const guest = (await srv.client().get('/api/people')).body.people.map(p => p.id);
  assert.ok(guest.includes(withPhoto.id));
  assert.ok(guest.includes(noPhoto.id));
  assert.equal((await srv.client().get(`/api/people/${noPhoto.id}/compat?birth=1990-05-17`)).status, 200);
  assert.ok(noPhoto.id in (await srv.client().get('/api/people/compat?birth=1990-05-17')).body.pct);
  assert.ok(guest.indexOf(withPhoto.id) < guest.indexOf(noPhoto.id));
  srv.app.db.run('UPDATE users SET consent_public_at = NULL WHERE id = ?', noPhoto.id);
  assert.ok(!(await srv.client().get('/api/people')).body.people.some(p => p.id === noPhoto.id));
  assert.equal((await srv.client().get(`/api/people/${noPhoto.id}/compat?birth=1990-05-17`)).status, 404);
  assert.ok(await person(withPhoto, noPhoto.id), 'в кабинете анкета без фото видна');
});

test('гостю анкеты без даты рождения и подробностей; совместимость считает сервер; частота запросов ограничена', async () => {
  const a = await srv.user('guestview@example.ru');
  await a.post('/api/photos', { dataUrl: JPEG });
  const g = srv.client();
  const r = await g.get('/api/people');
  assert.equal(r.status, 200);
  const p = r.body.people.find(x => x.id === a.id);
  assert.ok(p);
  assert.ok(Number.isInteger(p.age) && Number.isInteger(p.z));
  for (const k of ['birth', 'about', 'income', 'job', 'height', 'interests', 'goal', 'gifts', 'writes']) assert.ok(!(k in p), `гостю отдаётся поле ${k}`);
  assert.ok(!/\d{4}-\d{2}-\d{2}/.test(JSON.stringify(r.body)), 'в ответе гостю есть полная дата');
  // Совместимость: только по дате, введённой самим гостем; чужие даты не возвращаются.
  assert.equal((await g.get('/api/people/compat?birth=bad')).status, 400);
  assert.equal((await g.get('/api/people/compat?birth=2015-01-01')).status, 400);
  const c = await g.get('/api/people/compat?birth=1990-05-17');
  assert.equal(c.status, 200);
  assert.ok(c.body.pct[a.id] >= 0 && c.body.pct[a.id] <= 100);
  const one = await g.get(`/api/people/${a.id}/compat?birth=1990-05-17`);
  assert.equal(one.status, 200);
  assert.equal(one.body.res.total, c.body.pct[a.id]);
  assert.ok(!/\d{4}-\d{2}-\d{2}/.test(JSON.stringify(one.body)));
  // Вошедшим данные прежние (дата нужна кабинету).
  const full = await srv.user('guestview2@example.ru');
  assert.ok((await full.get('/api/people')).body.people.find(x => x.id === a.id).birth);
  // Выгрузка скриптом упирается в ограничение.
  let last;
  for (let i = 0; i < 70; i++) last = await g.get('/api/people');
  assert.equal(last.status, 429);
});

test('admin.html отдаётся только вошедшему администратору', async () => {
  const noAuth = await fetch(srv.base + '/admin.html', { redirect: 'manual' });
  assert.equal(noAuth.status, 302);
  assert.equal(noAuth.headers.get('location'), '/#admin-login');
  const user = await srv.user('notadmin@example.ru');
  const asUser = await fetch(srv.base + '/admin.html', { redirect: 'manual', headers: { cookie: user.cookie || '' } });
  assert.equal(asUser.status, 302);
  const ok = await fetch(srv.base + '/admin.html', { redirect: 'manual', headers: { cookie: admin.cookie || '' } });
  assert.ok(admin.cookie, 'у клиента есть cookie');
  assert.equal(ok.status, 200);
});

test('скрытый возраст: дата рождения и возраст не уходят ни участникам, ни гостям, а проценты те же', async tt => {
  const srv = await startServer();
  tt.after(() => srv.close());
  const a = await srv.user('hideage@example.ru', { birth: '1981-07-14' });
  const b = await srv.user('hideage-viewer@example.ru', { birth: '1990-05-01' });
  await a.post('/api/photos', { dataUrl: JPEG });
  const open = (await b.get(`/api/people/${a.id}?peek=1`)).body.person;
  assert.equal(open.birth, '1981-07-14');
  const pctOpen = (await srv.client().get('/api/people/compat?birth=1990-05-01')).body.pct[a.id];
  setVip(srv.app, a.id);
  await a.put('/api/settings', { hideAge: true });
  const member = await person(b, a.id), one = (await b.get(`/api/people/${a.id}?peek=1`)).body.person, guest = await person(srv.client(), a.id);
  for (const p of [member, one, guest]) {
    assert.equal(p.hideAge, true);
    assert.equal(p.birth, undefined);
    assert.equal(p.age, undefined);
    assert.ok(!JSON.stringify(p).includes('1981'));
  }
  assert.equal(member.hres.total, pctOpen);
  assert.equal(member.hres.arc, null);
  const res = (await srv.client().get(`/api/people/${a.id}/compat?birth=1990-05-01`)).body.res;
  assert.equal(res.total, pctOpen);
  assert.equal(res.pairArcanum, null);
  assert.deepEqual(res.parts.filter(x => x.why).map(x => x.key), ['zod']);
});

test('«Скрыть анкету»: бесплатно, чужие не видят нигде, друзья и собеседники видят, можно вернуть', async tt => {
  const srv = await startServer();
  tt.after(() => srv.close());
  const a = await srv.user('hidden@example.ru');
  const stranger = await srv.user('hidden-stranger@example.ru');
  const pal = await srv.user('hidden-pal@example.ru');
  await a.post('/api/photos', { dataUrl: JPEG });
  assert.equal((await pal.post('/api/messages', { to: a.id, text: 'Привет' })).status, 200);
  await stranger.post('/api/like', { id: a.id });
  const r = await a.put('/api/settings', { hidden: true });
  assert.equal(r.status, 200);
  assert.equal(r.body.user.hidden, true);
  assert.equal(await person(stranger, a.id), undefined);
  assert.equal(await person(srv.client(), a.id), undefined);
  assert.equal((await srv.client().get('/api/people/compat?birth=1990-05-01')).body.pct[a.id], undefined);
  assert.equal((await srv.client().get(`/api/people/${a.id}/compat?birth=1990-05-01`)).status, 404);
  assert.equal((await stranger.get(`/api/people/${a.id}`)).status, 404);
  assert.notEqual((await stranger.post('/api/messages', { to: a.id, text: 'Привет' })).status, 200);
  assert.ok(!(await stranger.get('/api/state')).body.likes.includes(a.id));
  assert.ok(await person(pal, a.id));
  assert.ok((await pal.get('/api/state')).body.chats[a.id]);
  assert.equal((await a.post('/api/messages', { to: pal.id, text: 'И вам привет' })).status, 200);
  assert.equal((await a.put('/api/settings', { hidden: false })).body.user.hidden, false);
  assert.ok(await person(stranger, a.id));
  assert.ok(await person(srv.client(), a.id));
});
