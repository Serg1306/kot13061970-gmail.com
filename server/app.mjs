// Сборка приложения: база, почта, push, маршруты API, статика сайта и загрузок.
import { pairPage, pairSlug, parsePairSlug } from './para.mjs';
import { runMatchAlerts } from './matchAlert.mjs';
import { runWeekly } from './weekly.mjs';
import { pingIndexNow } from './indexnow.mjs';
import { giftPage } from './gifts.mjs';
import { findReportOrder, reportPage, ensureReportKey, reportPath } from './reportPage.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { loadConfig } from './config.mjs';
import { openDb } from './db.mjs';
import {
  HttpError, TEXT, allowVkFrame, isVkApp, clientIp, createLimiter, isHttps, parseCookies, readBody, safeJoin, securityHeaders, sendJson, sendText, serveFile,
} from './http.mjs';
import { createMailer } from './mail.mjs';
import { isSafeName } from './media.mjs';
import { sha256 } from './model.mjs';
import { createNotifier } from './notify.mjs';
import { destroySelfie, loadSecret, purgeBannedEmails } from './pd.mjs';
import { createPush } from './push.mjs';
import { scanFaces } from './photos.mjs';
import { createSms } from './sms.mjs';
import { createVisits } from './visits.mjs';
import { statsPage } from './statsPage.mjs';
import { createVkBot } from './vkbot.mjs';
import actionRoutes from './routes/actions.mjs';
import adminRoutes from './routes/admin.mjs';
import authRoutes from './routes/auth.mjs';
import oauthRoutes from './routes/oauth.mjs';
import payRoutes, { checkPendingOrders } from './routes/pay.mjs';
import peopleRoutes from './routes/people.mjs';
import statsRoutes from './routes/stats.mjs';
import profileRoutes from './routes/profile.mjs';
import okBotRoutes from './routes/okbot.mjs';
import { createOkBot } from './okbot.mjs';

const COOKIE = 'lvc_s';
const SESSION_TTL = 60 * 24 * 3600 * 1000;
const BODY_LIMIT = 8 * 1024 * 1024;
const MUTATING = new Set(['POST', 'PUT', 'DELETE', 'PATCH']);
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

// Маршрутизатор: '/api/photos/:id' → регулярное выражение с именованными группами.
function createRouter() {
  const routes = [];
  const route = (method, pattern, handler, opts = {}) => {
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$');
    routes.push({ method, re, handler, opts: { auth: 'profile', csrf: true, ...opts } });
  };
  const match = (method, pathname) => {
    let pathMatched = false;
    for (const r of routes) {
      const m = r.re.exec(pathname);
      if (!m) continue;
      pathMatched = true;
      if (r.method === method || (method === 'HEAD' && r.method === 'GET')) return { r, params: m.groups || {} };
    }
    return pathMatched ? 'method' : null;
  };
  return { route, match };
}

// Заглушка, когда push выключен (PUSH_ENABLED не равен 1): ключи не создаются, ничего не отправляется.
const DISABLED_PUSH = { enabled: false, publicKey: null, send: async () => 0 };

const silentLog = { info() {}, warn() {}, error() {} };

export function createApp(env = process.env, { log = console } = {}) {
  const config = loadConfig(env);
  for (const dir of [config.dataDir, config.uploadsDir, config.privateDir]) fs.mkdirSync(dir, { recursive: true });
  const logger = log || silentLog;
  const db = openDb(path.join(config.dataDir, 'lvc.sqlite'));
  const app = { config, db, log: logger, limiter: createLimiter(), mailer: createMailer(config, logger), sms: createSms(config, logger), push: config.pushEnabled ? createPush(config, logger) : DISABLED_PUSH };
  app.secret = loadSecret(config.dataDir);
  app.notify = createNotifier(app);

  const router = createRouter();
  for (const add of [authRoutes, oauthRoutes, profileRoutes, peopleRoutes, actionRoutes, payRoutes, adminRoutes, okBotRoutes, statsRoutes]) add(router.route);
  // Бот «ПАРА» в сообщениях группы ОК (включается командой lyubov-okbot): отвечает на вебхук /api/ok/webhook/<секрет>.
  app.okBot = config.okBot ? createOkBot(config.okBot, { log: logger, publicUrl: config.publicUrl }) : null;

  // Пользователь по cookie сессии. Время последней активности обновляется не чаще раза в минуту.
  function sessionUser(token) {
    if (!token || !TOKEN_RE.test(token)) return null;
    const now = Date.now();
    const user = db.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?', sha256(token), now);
    if (user && now - user.last_seen > 60e3) {
      db.run('UPDATE users SET last_seen = ? WHERE id = ?', now, user.id);
      user.last_seen = now;
    }
    return user || null;
  }

  function cookie(req, value, maxAgeSec) {
    const secure = isHttps(req, config.publicUrl) ? '; Secure' : '';
    return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
  }

  async function handleApi(req, res, url) {
    const found = router.match(req.method, url.pathname);
    if (!found) throw new HttpError(404, 'not_found');
    if (found === 'method') throw new HttpError(405, 'method_not_allowed');
    const { r, params } = found;
    const { opts } = r;
    if (MUTATING.has(req.method) && opts.csrf && req.headers['x-requested-with'] !== 'lvc') throw new HttpError(403, 'csrf');

    const token = parseCookies(req.headers.cookie)[COOKIE];
    const user = opts.auth === 'none' ? null : sessionUser(token);
    if (['user', 'profile', 'admin'].includes(opts.auth) && !user) throw new HttpError(401, 'auth');
    if (opts.auth === 'admin' && !config.adminEmails.has(user.email)) throw new HttpError(403, 'forbidden');
    if (opts.auth !== 'admin' && user?.banned && !opts.banned && opts.auth !== 'optional') throw new HttpError(403, 'banned');
    if (opts.auth === 'profile' && !user.name) throw new HttpError(409, 'profile_required');

    let raw = null, body = {};
    if (MUTATING.has(req.method)) {
      raw = await readBody(req, BODY_LIMIT);
      if (!opts.raw && raw.length) {
        try { body = JSON.parse(raw.toString('utf8')); } catch { throw new HttpError(400, 'bad_json'); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'bad_json');
      }
    }

    const ctx = {
      app, req, res, url, params, body, raw, user, token, ip: clientIp(req),
      startSession(userId) {
        const t = crypto.randomBytes(32).toString('base64url');
        const now = Date.now();
        db.run('INSERT INTO sessions (token_hash, user_id, created_at, expires) VALUES (?, ?, ?, ?)', sha256(t), userId, now, now + SESSION_TTL);
        res.setHeader('Set-Cookie', cookie(req, t, SESSION_TTL / 1000));
      },
      endSession() { res.setHeader('Set-Cookie', cookie(req, '', 0)); },
    };
    const out = await r.handler(ctx);
    if (res.headersSent) return;
    if (out && out[TEXT]) return sendText(res, out.status, out.body);
    sendJson(res, 200, out === undefined ? { ok: true } : out);
  }

  const visits = createVisits(db);

  // Основной домен из PUBLIC_URL (без www), например lyubovvcifrah.ru.
  function canonicalHost() {
    try { return config.publicUrl ? new URL(config.publicUrl).host.replace(/^www\./, '') : ''; } catch { return ''; }
  }

  // Страница «нет такой страницы» в стиле сайта — для адресов страниц; для файлов (картинки, скрипты) — короткий текст.
  function notFound(req, res, p) {
    const ext = path.extname(p).toLowerCase();
    if (ext === '' || ext === '.html') {
      let html = null;
      try { html = fs.readFileSync(path.join(config.siteDir, '404.html')); } catch { html = null; }
      if (html) {
        res.writeHead(404, { 'content-type': 'text/html; charset=utf-8', 'content-length': html.length, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
        return res.end(req.method === 'HEAD' ? undefined : html);
      }
    }
    return sendText(res, 404, 'Not found');
  }

  function handleStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method not allowed');
    const p = url.pathname;
    // Один адрес на страницу для поисковиков: www и /index.html ведут на основной адрес (301).
    const host = String(req.headers.host || '').toLowerCase();
    const main = canonicalHost();
    const bare = p.endsWith('/index.html') ? p.slice(0, -'index.html'.length) : p;
    const www = main && host === 'www.' + main;
    if (www || bare !== p) {
      res.writeHead(301, { location: (www ? new URL(config.publicUrl).protocol + '//' + main : '') + bare + url.search });
      return res.end();
    }
    if (p.startsWith('/uploads/')) {
      const name = p.slice('/uploads/'.length);
      if (isSafeName(name) && serveFile(req, res, path.join(config.uploadsDir, name), 'public, max-age=31536000, immutable')) return;
      return sendText(res, 404, 'Not found');
    }
    // Скрытые файлы и папки (.env, .git) не отдаются никогда.
    if (p.split('/').some(seg => seg.startsWith('.'))) return sendText(res, 404, 'Not found');
    // Купленный разбор по постоянной ссылке: /razbor/<заказ>/<ключ> (?download=1 — файлом). Вход не нужен.
    if (p.startsWith('/razbor/')) {
      const [inv, key] = p.slice('/razbor/'.length).split('/').map(x => { try { return decodeURIComponent(x || ''); } catch { return ''; } });
      const order = findReportOrder(db, inv, key);
      if (!order) return sendText(res, 404, 'Not found');
      const noStore = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' };
      if (order.status !== 'paid' && order.status !== 'new') return sendText(res, 404, 'Not found');
      if (order.status !== 'paid') {
        const wait = Buffer.from('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="5"><title>Оплата обрабатывается</title><body style="font:16px/1.5 system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 18px"><h1>Оплата обрабатывается</h1><p>Как только банк подтвердит оплату, разбор появится на этой странице. Она обновляется сама.</p></body>');
        res.writeHead(202, { 'content-type': 'text/html; charset=utf-8', 'content-length': wait.length, ...noStore });
        return res.end(req.method === 'HEAD' ? undefined : wait);
      }
      const download = url.searchParams.get('download') === '1';
      const html = Buffer.from(reportPage(order, { base: config.publicUrl || `${isHttps(req, config.publicUrl) ? 'https' : 'http'}://${host}`, download }));
      const head = { 'content-type': 'text/html; charset=utf-8', 'content-length': html.length, ...noStore };
      if (download) head['content-disposition'] = `attachment; filename="razbor-${String(order.inv_id).replace(/[^\w-]/g, '')}.html"`;
      res.writeHead(200, head);
      return res.end(req.method === 'HEAD' ? undefined : html);
    }
    // Подарочный сертификат: /podarok/ABCD-EFGH — открытка и активация подарка (server/gifts.mjs).
    if (p.startsWith('/podarok/')) {
      const html = giftPage(db, p.slice('/podarok/'.length).replace(/%2D/gi, '-').replace(/\/$/, ''));
      if (!html) return notFound(req, res, p);
      const buf = Buffer.from(html);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': buf.length, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' });
      return res.end(req.method === 'HEAD' ? undefined : buf);
    }
    // Разбор пары: /para/24-03-1992-i-17-02-1988 (форма без скрипта приходит на /para/?a=…&b=…).
    if (p === '/para' || p.startsWith('/para/')) {
      const slug = p.replace(/^\/para\/?/, '').replace(/\/$/, '');
      if (!slug) {
        const a = url.searchParams.get('a') || '', b = url.searchParams.get('b') || '';
        const ok = /^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b) && parsePairSlug(pairSlug(a, b));
        res.writeHead(ok ? 301 : 302, { location: ok ? '/para/' + pairSlug(a, b) : '/calc' });
        return res.end();
      }
      const pair = parsePairSlug(slug);
      if (!pair) return notFound(req, res, p);
      const html = Buffer.from(pairPage(pair, config.publicUrl || `${isHttps(req, config.publicUrl) ? 'https' : 'http'}://${host}`));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': html.length, 'cache-control': 'public, max-age=3600' });
      return res.end(req.method === 'HEAD' ? undefined : html);
    }
    // Старый калькулятор спорил с /calc в поиске Яндекса (29.12.2026): один адрес, метки и даты в ссылке сохраняются.
    if (p === '/sovmestimost.html' || p === '/sovmestimost') { res.writeHead(301, { location: '/calc' + url.search }); return res.end(); }
    // Лёгкий калькулятор: /calc без перенаправления на /calc.html (на мобильном интернете каждый лишний запрос — заметная пауза).
    if (p === '/calc' || p === '/calc/' || p === '/calc.html') {
      if (!serveFile(req, res, path.join(config.siteDir, 'calc.html'), 'no-cache')) notFound(req, res, p);
      return;
    }
    // Числа переходов — только участникам из STATS_VIEWERS; остальным «нет такой страницы».
    if (p === '/cifry') {
      const u = sessionUser(parseCookies(req.headers.cookie)[COOKIE]);
      if (!u || u.banned || !config.statsViewers.has(u.id)) return notFound(req, res, p);
      const html = Buffer.from(statsPage(db));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': html.length, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' });
      return res.end(req.method === 'HEAD' ? undefined : html);
    }
    // Страница модерации — только вошедшему администратору; остальным она не отдаётся (вход админа — /#admin-login).
    if (p === '/admin.html' || p === '/admin') {
      const u = sessionUser(parseCookies(req.headers.cookie)[COOKIE]);
      if (!u || !config.adminEmails.has(u.email)) { res.writeHead(302, { location: '/#admin-login', 'cache-control': 'no-store' }); return res.end(); }
      if (!serveFile(req, res, path.join(config.siteDir, 'admin.html'), 'no-store')) notFound(req, res, p);
      return;
    }
    let file = safeJoin(config.siteDir, p.endsWith('/') ? p + 'index.html' : p);
    if (!file) return sendText(res, 400, 'Bad request');
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      // Папка без завершающего слэша — перенаправляем, чтобы относительные ссылки работали.
      if (!p.endsWith('/')) { res.writeHead(301, { location: p + '/' + url.search }); return res.end(); }
      file = path.join(file, 'index.html');
    }
    // Адрес без .html (так его отдавал Netlify и запомнил Google) ведёт на страницу с .html.
    if (!path.extname(p) && !p.endsWith('/') && !fs.existsSync(file) && fs.existsSync(file + '.html')) {
      res.writeHead(301, { location: p + '.html' + url.search }); return res.end();
    }
    const ext = path.extname(file).toLowerCase();
    // Скрипты и стили с меткой версии (app.js?v=40) не меняются — браузер хранит их год и не перекачивает;
    // при правке файла метку поднимают в index.html. Без метки — проверка при каждом заходе.
    const versioned = (ext === '.js' || ext === '.css') && /^\d+$/.test(url.searchParams.get('v') || '');
    const cache = versioned ? 'public, max-age=31536000, immutable'
      : ['.html', '.js', '.mjs', '.css', '.webmanifest', '.json'].includes(ext) ? 'no-cache' : 'public, max-age=86400';
    if (!serveFile(req, res, file, cache)) notFound(req, res, p);
  }

  async function handle(req, res) {
    securityHeaders(res, isHttps(req, config.publicUrl));
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return sendText(res, 400, 'Bad request'); }
    if (isVkApp(url.pathname)) allowVkFrame(res);
    try {
      if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
      else {
        // Счётчик переходов не должен мешать странице открыться.
        try { visits.track(req, url, { member: TOKEN_RE.test(parseCookies(req.headers.cookie)[COOKIE] || '') }); } catch (e) { logger.warn(`счётчик переходов: ${e.message}`); }
        handleStatic(req, res, url);
      }
    } catch (e) {
      if (res.headersSent) { res.destroy(); return; }
      if (e instanceof HttpError) return sendJson(res, e.status, { error: e.code, ...e.extra });
      logger.error(`${req.method} ${url.pathname}: ${e.stack || e}`);
      sendJson(res, 500, { error: 'server_error' });
    }
  }

  // Уборка: просроченные коды, сессии и сигналы звонков, счётчики лимитов.
  function cleanup() {
    const now = Date.now();
    db.run('DELETE FROM codes WHERE expires < ?', now);
    db.run('DELETE FROM sessions WHERE expires < ?', now);
    db.run('DELETE FROM signals WHERE t < ?', now - 60e3);
    // Селфи для проверки храним не дольше 30 дней (так обещает политика конфиденциальности).
    for (const u of db.all('SELECT id, email, verify_file FROM users WHERE verify_file IS NOT NULL AND verify_at < ?', now - 30 * 86400e3)) {
      destroySelfie(app, u, 'система (срок хранения 30 дней)');
      db.run("UPDATE users SET verify_file = NULL, verify_status = CASE verify_status WHEN 'pending' THEN 'none' ELSE verify_status END WHERE id = ?", u.id);
    }
    purgeBannedEmails(app);
    app.limiter.prune();
  }
  cleanup();
  const timer = setInterval(cleanup, 60e3);
  timer.unref();
  // Сверка неоплаченных счетов с Робокассой раз в 10 минут; ошибки сети не роняют сервер.
  const checkOrders = () => checkPendingOrders(app).catch(e => logger.warn(`сверка счетов: ${e.message}`));
  const payTimer = setInterval(checkOrders, 10 * 60e3);
  payTimer.unref();
  // «Сообщим, когда появится ваш человек»: раз в час, письмо не чаще раза в сутки на человека.
  const matchAlerts = () => runMatchAlerts(app).catch(e => logger.warn(`письма о совпадениях: ${e.message}`));
  const alertTimer = setInterval(matchAlerts, 60 * 60e3);
  alertTimer.unref();
  // «Пара недели»: проверяем раз в 5 минут, подбор — один раз в среду с 17:00 по Москве.
  const weekly = () => runWeekly(app).catch(e => logger.warn(`пара недели: ${e.message}`));
  const weeklyTimer = setInterval(weekly, 5 * 60e3);
  weeklyTimer.unref();
  // Сообщить поисковикам об изменённых страницах: через минуту после запуска и дальше раз в 3 часа, если остались неотправленные.
  const indexNow = () => pingIndexNow(app).catch(e => logger.warn(`IndexNow: ${e.message}`));
  const indexFirst = setTimeout(indexNow, 60e3), indexTimer = setInterval(indexNow, 3 * 3600e3);
  indexFirst.unref(); indexTimer.unref();
  // Проверка лиц на уже загруженных фото (после обновления — один раз, дальше только новые без отметки).
  const faces = scanFaces(app);
  // Бот «ПАРА» в сообщениях сообщества ВК (включается командой lyubov-vkbot).
  const vkBot = config.vkBot ? createVkBot(config.vkBot, { log: logger, publicUrl: config.publicUrl }).start() : null;
  if (vkBot) logger.info?.('Бот ВК «ПАРА» включён');

  const server = http.createServer((req, res) => { handle(req, res); });
  server.requestTimeout = 60e3;
  server.headersTimeout = 20e3;

  return {
    app, server, cleanup, checkOrders, matchAlerts, faces, vkBot,
    listen(port = config.port, host = config.host) {
      return new Promise(resolve => server.listen(port, host, () => resolve(server.address().port)));
    },
    close() {
      clearInterval(timer);
      clearInterval(payTimer);
      clearInterval(alertTimer);
      clearInterval(weeklyTimer);
      clearTimeout(indexFirst);
      clearInterval(indexTimer);
      faces.stop();
      vkBot?.stop();
      server.closeAllConnections?.();
      return new Promise(resolve => server.close(() => { db.close(); resolve(); }));
    },
  };
}
