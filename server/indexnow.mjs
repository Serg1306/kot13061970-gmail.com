// IndexNow (29.12.2026): после обновления сайта сами сообщаем Яндексу и другим поисковикам, какие страницы изменились,
// чтобы не отправлять их вручную в Вебмастере. Берём адреса из карт сайта: новая страница или новая дата lastmod — значит, изменилась.
// Ключ не секретный: он лежит файлом в корне сайта, так требует протокол. Google IndexNow не читает — для него карта сайта.
import fs from 'node:fs';
import path from 'node:path';

export const KEY = 'fbcb9cc522663d4f53738643330ea550';
const ENDPOINTS = ['https://yandex.com/indexnow', 'https://api.indexnow.org/indexnow'];
const MAPS = ['sitemap.xml', 'sitemap-sovmestimost.xml'];

export function sitemapUrls(siteDir) {
  const out = {};
  for (const f of MAPS) {
    let xml = '';
    try { xml = fs.readFileSync(path.join(siteDir, f), 'utf8'); } catch { continue; }
    for (const [, body] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = /<loc>\s*([^<\s]+)/.exec(body)?.[1], mod = /<lastmod>\s*([^<\s]+)/.exec(body)?.[1] || '';
      if (loc) out[loc] = mod;
    }
  }
  return out;
}

// Каждый поисковик отмечается отдельно: если один не ответил, в следующий раз отправим только ему.
export async function pingIndexNow({ config, log }, { post = fetch } = {}) {
  if (config.publicUrl !== 'https://lyubovvcifrah.ru') return 0;
  const file = path.join(config.dataDir, 'indexnow.json'), host = new URL(config.publicUrl).host;
  let state = {};
  try { state = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { /* первый запуск */ }
  const urls = Object.entries(sitemapUrls(config.siteDir)).filter(([u]) => u.startsWith(config.publicUrl + '/'));
  let sent = 0;
  for (const ep of ENDPOINTS) {
    const seen = state[ep] || {}, list = urls.filter(([u, m]) => seen[u] !== m);
    if (!list.length) continue;
    try {
      const r = await post(ep, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(20e3),
        body: JSON.stringify({ host, key: KEY, keyLocation: `${config.publicUrl}/${KEY}.txt`, urlList: list.map(([u]) => u) }) });
      log.log?.(`IndexNow ${new URL(ep).host}: ${list.length} адресов, ответ ${r.status}`);
      // 202 — ключ ещё проверяют, по правилам протокола нужно повторить: не отмечаем.
      if (r.status !== 200) continue;
      state[ep] = Object.fromEntries(urls); sent += list.length;
      fs.writeFileSync(file, JSON.stringify(state));
    } catch (e) { log.warn?.(`IndexNow ${new URL(ep).host}: ${e.message}`); }
  }
  return sent;
}
