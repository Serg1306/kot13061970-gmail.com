// Страница «Кто мне подходит» (/kto-mne-podhodit.html, 02.01.2027): у одинокого человека есть только своя дата.
// Сравниваем её со всеми датами людей близкого возраста (формула compat.js), ниже — настоящие анкеты с сайта.
// Пол и дата уходят в черновик регистрации (lvc.regDraft), чтобы не вводить их второй раз.
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var store = {
    get: function (k) { try { var v = localStorage.getItem('lvc.' + k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem('lvc.' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var goal = function (n, p) { try { if (window.ym && window.__lvcYmId) window.ym(window.__lvcYmId, 'reachGoal', n, p || {}); } catch (e) {} };
  var iso = function (t) { return new Date(t).toISOString().slice(0, 10); };
  var ageOf = function (s) { var p = s.split('-').map(Number), n = new Date(), a = n.getFullYear() - p[0]; return n.getMonth() + 1 < p[1] || (n.getMonth() + 1 === p[1] && n.getDate() < p[2]) ? a - 1 : a; };
  // Как goodName в app.js: без цифр и «ааа».
  var nameOk = function (n) { var t = String(n || '').trim(); return t.length >= 2 && /^[\p{L}][\p{L} '’.-]*$/u.test(t) && new Set(t.toLowerCase().replace(/[^\p{L}]/gu, '')).size > 1; };
  var f = $('#kto'), run = 0;
  f.b.max = iso(Date.now());

  // Возраст, который обычно ищут: девушкам — от −10 до +15 лет, мужчинам — от −15 до +10.
  function span(g) { return g === 'f' ? [-10, 15] : [-15, 10]; }

  function best(birth, g) {
    var L = window.LVC, me = ageOf(birth), y = +birth.slice(0, 4), s = span(g), n = 0, hi = 0;
    var by = { sign: {}, year: {}, num: {} }, glyph = {};
    var add = function (o, k, v) { var x = o[k] || (o[k] = [0, 0]); x[0]++; if (v >= 85) x[1]++; };
    for (var t = Date.UTC(y - s[1] - 1, 0, 1), end = Date.UTC(y - s[0] + 1, 11, 31); t <= end; t += 864e5) {
      var d = iso(t), a = ageOf(d); if (a < 18 || a - me < s[0] || a - me > s[1]) continue;
      var p = L.parse(d), z = L.zodiac(p), v = L.compat(birth, d).total;
      glyph[z.name] = z.glyph; n++; if (v >= 85) hi++;
      add(by.sign, z.name, v); add(by.year, p.y, v); add(by.num, L.lifePath(p), v);
    }
    // Годы по краям возраста неполные: сравниваем только те, где набралось хотя бы полгода.
    var top = function (o, c, min) { return Object.keys(o).filter(function (k) { return o[k][0] >= (min || 1) && o[k][1]; }).sort(function (a, b) { return o[b][1] / o[b][0] - o[a][1] / o[a][0]; }).slice(0, c); };
    return { signs: top(by.sign, 3), glyph: glyph, years: top(by.year, 4, 180).sort(), nums: top(by.num, 3, 60).sort(function (a, b) { return a - b; }), share: n ? hi / n : 0 };
  }

  function row(small, big, text) {
    var li = document.createElement('li'), s = document.createElement('small'), b = document.createElement('b'), t = document.createElement('span');
    s.textContent = small; b.textContent = big; t.textContent = text; li.append(s, b, t); return li;
  }
  var get = function (u) { return fetch(u, { headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
  var word = function (n, a, b, c) { var x = n % 100, y = n % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };

  function people(birth, g, my) {
    $('#who').hidden = true; $('#whoNote').textContent = ''; $('#alert').hidden = true;
    Promise.all([get('/api/people'), get('/api/people/compat?birth=' + encodeURIComponent(birth))]).then(function (r) {
      if (my !== run) return;
      var me = ageOf(birth), s = span(g), pct = r[1].pct || {};
      var all = (r[0].people || []).filter(function (p) {
        var a = p.age != null ? p.age : p.birth ? ageOf(p.birth) : null;
        p.a = a;
        return p.g && p.g !== g && pct[p.id] != null && (a === null || (a >= 18 && a - me >= s[0] && a - me <= s[1]));
      }).sort(function (a, b) { return pct[b.id] - pct[a.id]; });
      var hi = all.filter(function (p) { return pct[p.id] >= 85; }).length;
      var show = all.filter(function (p) { var m = (p.media || [])[0]; return m && m.type === 'photo' && !m.noFace && nameOk(p.name); }).slice(0, 4);
      if (show.length >= 2) {
        $('#whoT').textContent = 'Уже на сайте';
        var box = $('#faces'); box.textContent = '';
        show.forEach(function (p) {
          var a = document.createElement('a'), i = document.createElement('img'), b = document.createElement('b'), t = document.createElement('span');
          a.className = 'face'; a.href = '/#join'; a.dataset.goal = 'cta_click'; a.dataset.from = 'kto-face';
          i.src = p.media[0].src; i.alt = ''; i.loading = 'lazy'; b.textContent = pct[p.id] + '%'; t.textContent = p.name + (p.a ? ', ' + p.a : '');
          a.append(i, b, t); box.append(a);
        });
        $('#who').hidden = false;
      }
      $('#whoNote').textContent = hi
        ? 'С совпадением от 85% вашего возраста сейчас ' + hi + ' ' + word(hi, 'анкета', 'анкеты', 'анкет') + '. Сайт новый, люди добавляются.'
        : 'С совпадением от 85% анкет вашего возраста пока нет: сайт новый. Мы можем написать вам на почту, когда такой человек появится.';
      $('#alert').hidden = hi > 0;
    }).catch(function () {});
  }

  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var g = (f.querySelector('[name=g]:checked') || {}).value, b = f.b.value, err = $('#err'); err.textContent = '';
    if (!g) { err.textContent = 'Выберите, кто вы: девушка или мужчина.'; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b) || !window.LVC) { err.textContent = 'Выберите день, месяц и год рождения.'; return; }
    if (ageOf(b) < 18) { $('#res').hidden = true; err.textContent = 'Сайт знакомств работает только для людей старше 18 лет.'; return; }
    var my = ++run, r = best(b, g), L = window.LVC, z = L.zodiac(L.parse(b)), fit = $('#fit'); fit.textContent = '';
    fit.append(
      row('Знаки', r.signs.map(function (s) { return r.glyph[s] + '\uFE0E ' + s; }).join(', '), 'Вы ' + z.name + ', ваша стихия — ' + z.el + '.'),
      row('Годы рождения', r.years.join(', '), 'Среди людей этих лет высокое совпадение с вами встречается чаще всего.'),
      row('Числа судьбы', r.nums.join(', '), 'Ваше число — ' + L.lifePath(L.parse(b)) + '.'),
      row('Ваш шанс', Math.max(1, Math.round(r.share * 100)) + ' из 100', 'Столько людей близкого возраста совпадают с вами на 85% и выше.'));
    store.set('guestBirth', b);
    var d = store.get('regDraft') || {};
    if (!store.get('user')) store.set('regDraft', { t: Date.now(), ready: false, ok: false, name: d.name || '', birth: b, g: g, gp: true, seek: d.seek || '', city: d.city || '', known: false });
    $('#res').hidden = false; people(b, g, my); goal('kto_done');
    setTimeout(function () { $('#res').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('#resT').focus({ preventScroll: true }); }, 60);
  });

  // Письмо «появился ваш человек» включается только этой кнопкой, после регистрации (app.js, lvc.wantAlert).
  $('#alert').addEventListener('click', function () { store.set('wantAlert', 1); goal('alert_on', { from: 'kto' }); });

  $('#share').addEventListener('click', function () {
    var url = location.origin + '/kto-mne-podhodit.html?utm_source=share&utm_medium=kto', text = 'Кто тебе подходит по дате рождения? Нужна только твоя дата', b = this;
    goal('pair_share', { from: 'kto' });
    var copy = function () { navigator.clipboard.writeText(text + ': ' + url).then(function () { b.textContent = 'Ссылка скопирована, отправьте её'; }, function () { b.textContent = url; }); };
    if (navigator.share) navigator.share({ title: 'Любовь в цифрах', text: text, url: url }).catch(function (e) { if (e.name !== 'AbortError') copy(); }); else copy();
  });
})();
