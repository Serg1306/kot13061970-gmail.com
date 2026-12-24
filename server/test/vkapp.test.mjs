import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startServer } from './helpers.mjs';

let srv;
before(async () => { srv = await startServer(); });
after(() => srv.close());

test('мини-приложение ВК: /vk/ можно показать во фрейме vk.com и vk.ru, остальной сайт — нет', async () => {
  const vk = await fetch(srv.base + '/vk/');
  assert.equal(vk.status, 200);
  assert.equal(vk.headers.get('x-frame-options'), null);
  assert.match(vk.headers.get('content-security-policy'), /frame-ancestors https:\/\/vk\.com https:\/\/\*\.vk\.com https:\/\/vk\.ru/);
  assert.doesNotMatch(vk.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const home = await fetch(srv.base + '/');
  assert.equal(home.headers.get('x-frame-options'), 'DENY');
  assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const vkx = await fetch(srv.base + '/vkontakte.html');
  assert.notEqual(vkx.headers.get('x-frame-options'), null);
});
