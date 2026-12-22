/* Плашка cookie и Яндекс Метрика для статичных страниц (города, совместимость знаков и чисел).
   Тот же выбор и та же память, что на главной: localStorage «lvc.cookieOk» = "all" | "essential".
   Метрика загружается только после «Принять». Вебвизор выключен.
   Номер счётчика приходит с сервера (/api/config, metrikaId); пока его нет, ничего не загружается и плашки нет. */
(function () {
  'use strict';
  var KEY = 'lvc.cookieOk';
  function read() { try { var v = localStorage.getItem(KEY); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

  function startMetrika(id) {
    if (window.__lvcYm) return; window.__lvcYm = 1; window.__lvcYmId = +id;
    window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); };
    window.ym.l = Date.now();
    var sc = document.createElement('script'); sc.async = true; sc.src = 'https://mc.yandex.ru/metrika/tag.js';
    document.head.appendChild(sc);
    window.ym(+id, 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: false });
  }

  function addStyle() {
    var s = document.createElement('style');
    s.textContent =
      '.lvc-ck{position:fixed;left:1rem;right:1rem;bottom:1rem;max-width:34rem;margin:0 auto;z-index:2147483000;' +
      'background:#fff;color:#1b2340;border:2px solid #7fb0ff;border-radius:18px;padding:1rem 1.1rem;display:grid;gap:.65rem;' +
      'box-shadow:0 12px 40px rgba(0,0,0,.35);font:400 .95rem/1.45 system-ui,sans-serif}' +
      '.lvc-ck b{display:block;font-size:1.1rem;line-height:1.25}' +
      '.lvc-ck a{color:#2457d6;text-decoration:underline;margin-left:.25em}' +
      '.lvc-ck-b{display:grid;grid-template-columns:1fr 1fr;gap:.6rem}' +
      '.lvc-ck button{min-height:48px;width:100%;padding:.6rem 1rem;border-radius:999px;font:600 1rem/1.15 system-ui,sans-serif;cursor:pointer;' +
      'border:2px solid #2457d6;background:#fff;color:#2457d6}' +
      '.lvc-ck button[data-ck=all]{background:#2457d6;color:#fff}' +
      '.lvc-ck button:focus-visible{outline:3px solid #7fb0ff;outline-offset:2px}' +
      '@media(max-width:640px){.lvc-ck{left:0;right:0;bottom:0;max-width:none;border-width:2px 0 0;border-radius:18px 18px 0 0;' +
      'padding:.95rem 1rem calc(.95rem + env(safe-area-inset-bottom));max-height:45vh;overflow:auto}}';
    document.head.appendChild(s);
  }

  function banner(id) {
    addStyle();
    var n = document.createElement('div');
    n.className = 'lvc-ck'; n.setAttribute('role', 'region'); n.setAttribute('aria-label', 'Cookie');
    n.innerHTML =
      '<b>Можно учитывать ваше посещение?</b>' +
      '<span>Яндекс Метрика покажет, что на сайте удобно, а что нет. Она ставит cookie и передаёт Яндексу IP-адрес. Экран и переписку не записываем. ' +
      '<a href="/privacy.html#ru-10">Подробнее</a></span>' +
      '<span class="lvc-ck-b"><button type="button" data-ck="essential">Только нужные</button>' +
      '<button type="button" data-ck="all">Разрешить</button></span>';
    n.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-ck]') : null; if (!b) return;
      write(b.getAttribute('data-ck')); n.remove();
      if (b.getAttribute('data-ck') === 'all') startMetrika(id);
    });
    document.body.appendChild(n);
  }

  function init(cfg) {
    var id = String((cfg && cfg.metrikaId) || '');
    if (!/^\d+$/.test(id)) return;
    var ok = read();
    if (ok === 'all') startMetrika(id);
    else if (!ok) banner(id);
  }

  // Источник первого визита (как на главной): метки utm_* или внешний сайт, с которого пришли. Хранится в lvc.src
  // и уходит на сервер при регистрации. Свои ссылки меток не несут, чтобы не сбивать источники в Метрике.
  try {
    if (!localStorage.getItem('lvc.src')) {
      var q = new URLSearchParams(location.search), us = q.get('utm_source');
      var ref = document.referrer && document.referrer.indexOf(location.origin) !== 0 ? new URL(document.referrer).hostname.replace(/^www\./, '') : '';
      if (us || ref) localStorage.setItem('lvc.src', JSON.stringify(us ? { s: us, m: q.get('utm_medium') || '', c: q.get('utm_campaign') || '' } : { s: ref, m: 'referral' }));
    }
  } catch (e) {}

  // Переходы по своим ссылкам размечаются целью Метрики: <a data-goal="seo_cta" data-from="chisla-4-1">.
  // Параметр визита internal_click виден в Метрике и без настройки цели.
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('[data-goal]') : null; if (!a || !window.ym || !window.__lvcYmId) return;
    var from = a.getAttribute('data-from') || location.pathname;
    a.getAttribute('data-goal').split(/\s+/).forEach(function (g) {
      if (!g) return;
      window.ym(window.__lvcYmId, 'reachGoal', g, { from: from });
      var p = {}; p[g] = from; window.ym(window.__lvcYmId, 'params', { internal_click: p });
    });
  });

  fetch('/api/config').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(init);
})();
