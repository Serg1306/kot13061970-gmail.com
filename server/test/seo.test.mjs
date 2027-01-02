import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { startServer } from './helpers.mjs';

let srv;
before(async () => { srv = await startServer({ PUBLIC_URL: 'https://lyubovvcifrah.ru' }); });
after(() => srv.close());

// fetch не даёт подменить Host, поэтому обычный http.request.
const get = (path, host) => new Promise((resolve, reject) => {
  const req = http.request(srv.base + path, { headers: host ? { host } : {} }, res => {
    res.resume(); res.on('end', () => resolve({ status: res.statusCode, headers: { get: k => res.headers[k] } }));
  });
  req.on('error', reject); req.end();
});

test('www ведёт на адрес без www с тем же путём (301)', async () => {
  const r = await get('/goroda/moskva.html?x=1', 'www.lyubovvcifrah.ru');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), 'https://lyubovvcifrah.ru/goroda/moskva.html?x=1');
});

test('/index.html ведёт на папку (301)', async () => {
  const r = await get('/index.html', 'lyubovvcifrah.ru');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), '/');
  assert.equal((await get('/goroda/index.html', 'lyubovvcifrah.ru')).headers.get('location'), '/goroda/');
});

test('основной адрес и API не перенаправляются', async () => {
  assert.equal((await get('/', 'lyubovvcifrah.ru')).status, 200);
  assert.equal((await get('/', '127.0.0.1')).status, 200);
  assert.notEqual((await get('/api/config', 'www.lyubovvcifrah.ru')).status, 301);
});

test('адрес без .html ведёт на страницу с .html (301)', async () => {
  const r = await get('/goroda/chelyabinsk', 'lyubovvcifrah.ru');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), '/goroda/chelyabinsk.html');
  assert.equal((await get('/goroda/net-takogo', 'lyubovvcifrah.ru')).status, 404);
});

test('разбор пары: свой адрес /para/ДД-ММ-ГГГГ-i-ДД-ММ-ГГГГ', async () => {
  const r = await fetch(srv.base + '/para/24-03-1992-i-17-02-1988');
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /Совместимость 24\.03\.1992 и 17\.02\.1988/);
  assert.match(html, /rel="canonical" href="https:\/\/lyubovvcifrah\.ru\/para\/24-03-1992-i-17-02-1988"/);
  assert.match(html, /Отправить ему \/ ей/);
  assert.match(html, /Аркан пары/);
  // форма без скрипта ведёт на адрес разбора
  const q = await get('/para/?a=1992-03-24&b=1988-02-17', 'lyubovvcifrah.ru');
  assert.equal(q.status, 301);
  assert.equal(q.headers.get('location'), '/para/24-03-1992-i-17-02-1988');
  // несуществующая дата и мусор — 404
  assert.equal((await fetch(srv.base + '/para/31-02-1992-i-17-02-1988')).status, 404);
  assert.equal((await fetch(srv.base + '/para/abc')).status, 404);
  assert.equal((await get('/para/?a=x&b=y', 'lyubovvcifrah.ru')).status, 302);
});

test('страницы совместимости чисел судьбы: 81 пара, индекс, sitemap и ссылка с /para/', async () => {
  const hub = await fetch(srv.base + '/sovmestimost-chisel/');
  assert.equal(hub.status, 200);
  const h = await hub.text();
  assert.equal((h.match(/href="\/sovmestimost-chisel\/muzhchina-\d-zhenshchina-\d\.html"/g) || []).length >= 81, true);
  const r = await fetch(srv.base + '/sovmestimost-chisel/muzhchina-2-zhenshchina-8.html');
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /<h1>Совместимость чисел судьбы 2 и 8: мужчина 2 и женщина 8<\/h1>/);
  assert.match(html, /rel="canonical" href="https:\/\/lyubovvcifrah\.ru\/sovmestimost-chisel\/muzhchina-2-zhenshchina-8\.html"/);
  assert.match(html, />94<small>%/); // 2 и 8 — одна семья чисел, как в compat.js
  const sm = await (await fetch(srv.base + '/sitemap-sovmestimost.xml')).text();
  assert.equal((sm.match(/sovmestimost-chisel\/muzhchina-/g) || []).length, 81);
  // 24.03.1992 — число судьбы 3, 17.02.1988 — 9
  const para = await (await fetch(srv.base + '/para/24-03-1992-i-17-02-1988')).text();
  assert.match(para, /href="\/sovmestimost-chisel\/muzhchina-3-zhenshchina-9\.html"/);
});

test('главная: стили и скрипт — отдельными файлами, с меткой версии кэшируются на год', async () => {
  const html = await (await fetch(srv.base + '/')).text();
  assert.ok(html.length < 120000, `главная ${html.length} байт`);
  // app.js подгружает boot.js (путь в data-app), сам boot.js — обычным тегом
  const js = html.match(/data-app="(app\.js\?v=\d+)"/)?.[1], boot = html.match(/src="(boot\.js\?v=\d+)"/)?.[1];
  const css = html.match(/href="(app\.css\?v=\d+)"/)?.[1];
  assert.ok(js && boot && css);
  assert.match((await get('/' + js)).headers.get('cache-control'), /max-age=31536000, immutable/);
  assert.match((await get('/' + boot)).headers.get('cache-control'), /max-age=31536000, immutable/);
  assert.match((await get('/' + css)).headers.get('cache-control'), /immutable/);
  assert.equal((await get('/app.js')).headers.get('cache-control'), 'no-cache');
});

test('старый калькулятор ведёт на /calc и сохраняет метки', async () => {
  const r = await fetch(srv.base + '/sovmestimost.html?utm_source=share&d1=1990-01-02', { redirect: 'manual' });
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), '/calc?utm_source=share&d1=1990-01-02');
});

test('свои ссылки без utm-меток', async () => {
  for (const p of ['/calc', '/sovmestimost-chisel/', '/sovmestimost-chisel/muzhchina-4-zhenshchina-1.html', '/para/24-03-1992-i-17-02-1988']) {
    const html = await (await fetch(srv.base + p)).text();
    assert.doesNotMatch(html.replace(/utm_source=share[^"']*/g, ''), /href="\/[^"]*utm_/, p);
  }
});

test('несуществующая страница — 404 в оформлении сайта, файл — короткий ответ', async () => {
  const page = await fetch(srv.base + '/net-takoy-stranicy');
  assert.equal(page.status, 404);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /Такой страницы нет/);
  assert.equal((await fetch(srv.base + '/para/99-99-1990-i-01-01-1990')).status, 404);
  const file = await fetch(srv.base + '/media/net-takogo.jpg');
  assert.equal(file.status, 404);
  assert.match(file.headers.get('content-type'), /text\/plain/);
});

test('страница приложения /app.html для рекламы открывается', async () => {
  assert.equal((await fetch(srv.base + '/app.html')).status, 200);
});

test('llms.txt и разметка: FAQPage на главной и в городах, Article на страницах знаков, og:url у /app.html', async () => {
  const llms = await fetch(srv.base + '/llms.txt');
  assert.equal(llms.status, 200);
  assert.match(await llms.text(), /^# Любовь в цифрах/);
  const ld = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])['@graph'] || []).map(n => n['@type']);
  const home = await (await fetch(srv.base + '/')).text();
  assert.ok(ld(home).includes('FAQPage') && ld(home).includes('Organization'));
  assert.match(home, /href="app\.html"/);
  assert.ok(ld(await (await fetch(srv.base + '/goroda/moskva.html')).text()).includes('FAQPage'));
  const sign = await (await fetch(srv.base + '/sovmestimost-znakov/bliznecy-deva.html')).text();
  assert.ok(ld(sign).includes('Article'));
  assert.match(sign, /og:url" content="https:\/\/lyubovvcifrah\.ru\/sovmestimost-znakov\/bliznecy-deva\.html"/);
  assert.match(sign, /og:image:width/);
  assert.match(await (await fetch(srv.base + '/app.html')).text(), /og:url" content="https:\/\/lyubovvcifrah\.ru\/app\.html"/);
});

test('Метрика (после согласия на cookie) подключена на всех страницах сайта', async () => {
  const pages = ['/', '/app.html', '/sovmestimost.html', '/oferta.html', '/privacy.html', '/terms.html', '/consent.html', '/recommendations.html',
    '/goroda/moskva.html', '/sovmestimost-znakov/bliznecy-deva.html', '/sovmestimost-chisel/', '/para/24-03-1992-i-17-02-1988', '/net-takoy-stranicy'];
  for (const p of pages) {
    const html = await (await fetch(srv.base + p)).text();
    assert.match(html, /cookie-metrika\.js|app\.js\?v=|mc\.yandex\.ru\/metrika\/tag\.js/, p);
  }
});

test('«Кто мне подходит»: страница по одной дате открывается, есть в карте сайта, ссылки без utm', async () => {
  const r = await fetch(srv.base + '/kto-mne-podhodit.html');
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /rel="canonical" href="https:\/\/lyubovvcifrah\.ru\/kto-mne-podhodit\.html"/);
  assert.doesNotMatch(html, /href="\/[^"]*utm_/);
  assert.equal((await fetch(srv.base + '/kto.js')).status, 200);
  assert.match(await (await fetch(srv.base + '/sitemap.xml')).text(), /kto-mne-podhodit\.html/);
});
