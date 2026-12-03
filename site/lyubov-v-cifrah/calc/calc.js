// Лёгкий калькулятор /calc/ (03.12.2026): та же формула, что на главной (window.LVC из /compat.js), без кабинета и видео.
// Открывается из Telegram-бота (Mini App), из постов и с /?check=… не зависит. Адрес /calc/?a=ГГГГ-ММ-ДД&b=ГГГГ-ММ-ДД
// сразу показывает результат (так бот передаёт даты), /calc/?check=ГГГГ-ММ-ДД ставит дату позвавшего во второе поле.
(() => {
  const $ = s => document.querySelector(s);
  const L = window.LVC;
  const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s)) && s >= '1920-01-01' && Date.parse(s) <= Date.now();
  const ageOf = s => { const b = new Date(s), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--; return a; };
  const dmy = s => s.split('-').reverse().join('-');
  const SITE = location.origin;
  // В Telegram (Mini App или встроенный браузер) делимся через окно «Поделиться» самого Telegram.
  const inTelegram = /tgWebApp/.test(location.hash) || /Telegram/i.test(navigator.userAgent) || 'TelegramWebviewProxy' in window;
  const f = $('#calc');
  let tt;
  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 3400); };

  function show(a, b) {
    const r = L.compat(a, b);
    $('#pct').innerHTML = `${r.total}<small>%</small>`;
    $('#verdict').textContent = L.verdictOf(r.total);
    const pts = p => Math.round(p.v * p.w), max = p => Math.round(p.w * 100);
    $('#lines').innerHTML = r.parts.map(p => `<li style="--c:${p.c}"><b>${p.t}<em>${pts(p)} / ${max(p)}</em></b><span></span></li>`).join('');
    [...$('#lines').children].forEach((li, i) => { li.querySelector('span').textContent = r.parts[i].why; li.querySelector('em').style.fontStyle = 'normal'; });
    $('#full').href = `/para/${dmy(a)}-i-${dmy(b)}`;
    $('#res').hidden = false;
    $('#res').dataset.a = a;
    // Первая дата — дата человека: её же подставит регистрация на сайте (тот же ключ, что на главной).
    try { if (ageOf(a) >= 18 && !localStorage.getItem('lvc.user')) localStorage.setItem('lvc.guestBirth', JSON.stringify(a)); } catch {}
    $('#res').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    try { if (window.ym && window.__lvcYmId) window.ym(window.__lvcYmId, 'reachGoal', 'calc_done', { from: inTelegram ? 'telegram' : 'calc' }); } catch {}
  }

  f.addEventListener('submit', e => {
    e.preventDefault();
    const [a, b] = [f.a.value, f.b.value];
    if (!valid(a) || !valid(b)) return toast('Покрутите колёсики: выберите обе даты рождения.');
    show(a, b);
  });

  $('#check').addEventListener('click', async () => {
    const a = $('#res').dataset.a; if (!valid(a)) return;
    const url = `${SITE}/?check=${a}&utm_source=share&utm_medium=check`, text = 'Проверь, насколько мы совместимы по датам рождения';
    if (inTelegram) { location.href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`; return; }
    if (navigator.share) { try { await navigator.share({ title: 'Любовь в цифрах', text, url }); return; } catch (err) { if (err.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}: ${url}`); toast('Ссылка скопирована: отправьте её партнёру или другу.'); }
    catch { toast(url); }
  });

  // Даты из адреса: от бота (?a=&b=) — сразу результат; из приглашения (?check=) — дата позвавшего во втором поле.
  const q = new URLSearchParams(location.search);
  if (valid(q.get('check'))) f.b.value = q.get('check');
  if (valid(q.get('a'))) f.a.value = q.get('a');
  else { try { const g = JSON.parse(localStorage.getItem('lvc.guestBirth') || 'null'); if (valid(g)) f.a.value = g; } catch {} }
  if (valid(q.get('b'))) f.b.value = q.get('b');
  if (valid(q.get('a')) && valid(q.get('b'))) show(q.get('a'), q.get('b'));
})();
