#!/usr/bin/env bash
# Включает HTTP/2 для сайта в nginx: браузер берёт все файлы страницы одним соединением параллельно,
# а не порциями по 6, как в HTTP/1.1, — на телефоне с мобильным интернетом это заметно быстрее.
# Нужен уже подключённый HTTPS (lyubov-domain). Повторный запуск ничего не меняет.
# Запуск на сервере: sudo bash /opt/lyubov/deploy/lyubov-http2.sh
set -e
CONF=${1:-/etc/nginx/sites-available/lyubov}
[ -f "$CONF" ] || { echo "Нет файла $CONF — сначала установите сайт (install.sh)."; exit 1; }
if ! grep -q 'listen .*443' "$CONF"; then echo "HTTPS ещё не подключён: сначала запустите lyubov-domain."; exit 0; fi

V=$(nginx -v 2>&1 | sed -n 's#.*nginx/\([0-9.]*\).*#\1#p')
cp "$CONF" "$CONF.bak-http2"
if [ "$(printf '%s\n%s\n' 1.25.1 "$V" | sort -V | head -1)" = 1.25.1 ]; then
  # nginx 1.25.1 и новее: отдельная строка «http2 on;» после первой строки listen … 443
  sed -i -E '/listen .*443/s/ http2//' "$CONF"
  grep -q 'http2 on;' "$CONF" || sed -i -E '0,/listen .*443/{/listen .*443/a\    http2 on;
}' "$CONF"
else
  # nginx до 1.25.1: слово http2 в самой строке listen … 443 ssl
  sed -i -E '/listen .*443/{/http2/!s/443 ssl/443 ssl http2/}' "$CONF"
fi

if cmp -s "$CONF" "$CONF.bak-http2"; then rm -f "$CONF.bak-http2"; echo "HTTP/2 уже включён (nginx $V)."; exit 0; fi
if nginx -t -q 2>/dev/null; then
  systemctl reload nginx
  rm -f "$CONF.bak-http2"
  echo "HTTP/2 включён (nginx $V). Проверка: curl -sI --http2 https://ваш-домен | head -1 — должно быть HTTP/2 200."
else
  mv "$CONF.bak-http2" "$CONF"
  echo "nginx не принял настройку, вернул как было. Подробности: nginx -t"
  exit 1
fi
