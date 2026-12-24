// Мини-приложение ВКонтакте «Любовь в цифрах»: калькулятор совместимости и переход на сайт.
// vk-bridge.js — @vkontakte/vk-bridge 2.15 (MIT), лежит рядом: скрипты только со своего сервера.
(() => {
  const $ = s => document.querySelector(s);
  const bridge = window.vkBridge;
  const q = new URLSearchParams(location.search);
  const appId = q.get('vk_app_id');
  const SITE = 'https://lyubovvcifrah.ru';
  const UTM = 'utm_source=vk_miniapp&utm_medium=app';
  const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && +s.slice(0, 4) > 1900 && Date.parse(s) <= Date.now();

  if (bridge) bridge.send('VKWebAppInit').catch(() => {});

  // Своя дата: если человек показывает день рождения в профиле ВК, подставляем её (на сервер не уходит).
  if (bridge && appId) {
    bridge.send('VKWebAppGetUserInfo').then(u => {
      const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(u?.bdate || '');
      if (m && !$('#d1').value) $('#d1').value = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }).catch(() => {});
  }

  function show(a, b) {
    const r = window.LVC.compat(a, b);
    $('#pct').innerHTML = `${r.total}<small>%</small>`;
    $('#verdict').textContent = window.LVC.verdictOf(r.total);
    $('#parts').innerHTML = r.parts.map(p => `<li style="--c:${p.c.replace('var(--rose)', '#ff7aa6').replace('var(--sun)', '#f2b84a').replace('var(--sea)', '#8eaaff').replace('var(--plum)', '#a283f0')}"><b>${p.t}<span>${p.v}%</span></b><span>${p.why}</span></li>`).join('');
    $('#join').href = `${SITE}/?${UTM}&utm_campaign=join#join`;
    const slug = d => d.split('-').reverse().join('-');
    $('#report').href = `${SITE}/para/${slug(a)}-i-${slug(b)}?${UTM}&utm_campaign=report`;
    $('#result').hidden = false;
    $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('#form').addEventListener('submit', e => {
    e.preventDefault();
    const a = $('#d1').value, b = $('#d2').value;
    if (!valid(a) || !valid(b)) return;
    show(a, b);
  });

  // Пригласить друга: ссылка на это же мини-приложение, внутри ВК — штатным окном «Поделиться».
  $('#share').addEventListener('click', async () => {
    const link = appId ? `https://vk.com/app${appId}` : `${SITE}/calc?${UTM}&utm_campaign=share`;
    if (bridge && appId) { try { await bridge.send('VKWebAppShare', { link }); return; } catch { /* окно закрыли */ return; } }
    if (navigator.share) { try { await navigator.share({ title: 'Любовь в цифрах', url: link }); } catch { /* отмена */ } return; }
    try { await navigator.clipboard.writeText(link); alert('Ссылка скопирована'); } catch { prompt('Ссылка', link); }
  });
})();
