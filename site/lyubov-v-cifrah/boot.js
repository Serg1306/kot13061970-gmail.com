// Ранняя загрузка главной: код кабинета (app.js, около 400 КБ) не нужен, чтобы увидеть первый экран и ввести даты.
// Сразу его грузим, только если без него не обойтись: человек уже вошёл, выбран не русский язык (страницу переводит app.js)
// или в адресе есть #… или ?… (вход, оплата, приглашение). Иначе — когда браузер освободится после загрузки страницы
// или при первом касании, нажатии клавиши или фокусе в поле, что раньше.
// Отправку формы, нажатие кнопки или смену списка до загрузки app.js откладываем и повторяем, когда он готов:
// так калькулятор первого экрана считает и с медленным интернетом. app.js сообщает о готовности событием «lvc:app».
(() => {
  const src = document.currentScript.dataset.app;
  let started = false, ready = false;
  const queue = [];
  addEventListener('lvc:app', () => { ready = true; queue.splice(0).forEach(f => f()); }, { once: true });
  function load() {
    if (started) return;
    started = true;
    const s = document.createElement('script');
    s.src = src;
    // без сети или при ошибке всё равно отпускаем отложенные действия, чтобы ничего не повисло
    s.onerror = () => dispatchEvent(new Event('lvc:app'));
    document.body.appendChild(s);
  }
  const get = k => { try { return JSON.parse(localStorage.getItem('lvc.' + k)); } catch { return null; } };
  const lang = get('lang') || (navigator.languages || [navigator.language || ''])[0] || 'ru';
  if (get('user') || !/^ru/i.test(lang) || location.hash.length > 1 || location.search.length > 1) load();
  else {
    const idle = () => (window.requestIdleCallback || setTimeout)(load, { timeout: 3000 });
    if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
    ['pointerdown', 'keydown', 'focusin', 'touchstart'].forEach(t => addEventListener(t, load, { once: true, passive: true, capture: true }));
  }
  // Действия до готовности app.js: перехватываем раньше всех обработчиков и повторяем один раз, когда он загрузится.
  const hold = (e, again) => {
    if (ready) return;
    e.preventDefault(); e.stopImmediatePropagation();
    load();
    queue.push(again);
  };
  addEventListener('submit', e => hold(e, () => e.target.requestSubmit()), true);
  // выбранное значение запоминаем: app.js при запуске ставит в списки свои значения (например, текущий язык)
  addEventListener('change', e => {
    const sel = e.target;
    if (sel.matches('select')) { const v = sel.value; hold(e, () => { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }); }
  }, true);
  addEventListener('click', e => {
    const b = e.target.closest('button:not([type=submit]):not(form button)');
    if (b) hold(e, () => b.click());
  }, true);
})();
