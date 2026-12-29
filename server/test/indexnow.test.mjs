import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { KEY, pingIndexNow } from '../indexnow.mjs';

test('IndexNow: первый раз все страницы, потом только изменённые; 202 и чужой адрес не считаются', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lvc-in-'));
  const map = m => fs.writeFileSync(path.join(dir, 'sitemap.xml'), `<urlset><url><loc>https://lyubovvcifrah.ru/a</loc><lastmod>${m}</lastmod></url><url><loc>https://lyubovvcifrah.ru/b</loc><lastmod>1</lastmod></url></urlset>`);
  map('1');
  const app = { config: { publicUrl: 'https://lyubovvcifrah.ru', siteDir: dir, dataDir: dir }, log: {} };
  let calls = [], status = 202;
  const post = async (url, o) => { calls.push([url, JSON.parse(o.body)]); return { status }; };
  assert.equal(await pingIndexNow(app, { post }), 0);
  status = 200;
  assert.equal(await pingIndexNow(app, { post }), 4);
  assert.equal(calls.at(-1)[1].key, KEY);
  calls = [];
  assert.equal(await pingIndexNow(app, { post }), 0);
  assert.equal(calls.length, 0);
  map('2');
  await pingIndexNow(app, { post });
  assert.deepEqual(calls[0][1].urlList, ['https://lyubovvcifrah.ru/a']);
  calls = [];
  assert.equal(await pingIndexNow({ ...app, config: { ...app.config, publicUrl: 'http://127.0.0.1' } }, { post }), 0);
  assert.equal(calls.length, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('файл ключа IndexNow лежит в корне сайта и совпадает с ключом', () => {
  const f = new URL(`../../site/lyubov-v-cifrah/${KEY}.txt`, import.meta.url);
  assert.equal(fs.readFileSync(f, 'utf8'), KEY);
});
