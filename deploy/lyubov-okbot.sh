#!/usr/bin/env bash
# Бот «ПАРА» в сообщениях группы Одноклассников (server/okbot.mjs). Запуск на сервере:
#   bash /opt/lyubov/deploy/lyubov-okbot.sh        — ввести ключ доступа группы и подключить вебхук
#   bash /opt/lyubov/deploy/lyubov-okbot.sh off    — выключить бота
# Ключ вводится здесь, на сервере, и никуда, кроме ОК, не отправляется.
set -e
. /usr/local/lib/lyubov-env.sh
SITE=$(grep -E '^PUBLIC_URL=' "$ENV_FILE" | tail -n1 | cut -d= -f2-)
SITE=${SITE%/}
[ -n "$SITE" ] || SITE=https://lyubovvcifrah.ru

okapi() { # okapi METHOD PATH [JSON] — запрос к Bot API ОК с ключом из $T
  if [ -n "${3:-}" ]; then curl -s -m 20 -X "$1" -H 'Content-Type: application/json;charset=utf-8' --data "$3" "https://api.ok.ru/graph/me/$2?access_token=$T"
  else curl -s -m 20 -X "$1" "https://api.ok.ru/graph/me/$2?access_token=$T"; fi
}

if [ "${1:-}" = off ]; then
  T=$(grep -E '^OK_BOT_TOKEN=' "$ENV_FILE" | tail -n1 | cut -d= -f2-)
  S=$(grep -E '^OK_BOT_SECRET=' "$ENV_FILE" | tail -n1 | cut -d= -f2-)
  [ -n "$T" ] && [ -n "$S" ] && okapi POST unsubscribe "{\"url\":\"$SITE/api/ok/webhook/$S\"}" >/dev/null || true
  setenv OK_BOT_TOKEN ""; setenv OK_BOT_SECRET ""
  systemctl restart lyubov
  echo "Бот в Одноклассниках выключен."; exit 0
fi

echo "Ключ доступа: группа в ОК → Настройки → Сообщения → внизу «Сгенерировать ключ доступа» (или «Ключ доступа»)."
read -r -s -p "Вставьте ключ правой кнопкой мыши и нажмите Enter (ввод не отображается): " T </dev/tty; echo
T=$(printf '%s' "$T" | tr -d '[:space:]')
[ ${#T} -ge 20 ] || { echo "Ключ слишком короткий — похоже, вставилось не всё. Ничего не сохранено, запустите команду ещё раз."; exit 1; }

# Проверяем ключ: список подписок группы отвечает только на верный ключ группы.
OUT=$(okapi GET subscriptions)
case "$OUT" in
  *error_code*|*error_msg*|"") echo "ОК не принял ключ: $OUT"; echo "Это должен быть ключ ГРУППЫ из раздела «Сообщения». Ничего не сохранено."; exit 1 ;;
esac

# Старый вебхук (если команду запускают повторно) убираем, чтобы ОК не слал события на прежний адрес.
OLD=$(grep -E '^OK_BOT_SECRET=' "$ENV_FILE" | tail -n1 | cut -d= -f2-)
[ -n "$OLD" ] && okapi POST unsubscribe "{\"url\":\"$SITE/api/ok/webhook/$OLD\"}" >/dev/null || true

S=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
setenv OK_BOT_TOKEN "$T"; setenv OK_BOT_SECRET "$S"
systemctl restart lyubov
sleep 3
SUB=$(okapi POST subscribe "{\"url\":\"$SITE/api/ok/webhook/$S\"}")
case "$SUB" in
  *'"success":true'*) ;;
  *) echo "Ключ сохранён, но ОК не подключил вебхук: $SUB"
     echo "Запустите команду ещё раз через минуту. Если повторится — журнал: journalctl -u lyubov -n 30 | grep ok-бот"; exit 1 ;;
esac
echo
echo "Готово. Бот «ПАРА» работает в Одноклассниках."
echo "Напишите группе в сообщения слово ПАРА — бот спросит две даты."
echo "Если бот молчит, ошибка видна в журнале: journalctl -u lyubov -n 30 | grep ok-бот"
