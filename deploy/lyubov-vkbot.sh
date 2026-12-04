#!/usr/bin/env bash
# Бот «ПАРА» в сообщениях сообщества ВК (server/vkbot.mjs). Запуск на сервере:
#   lyubov-vkbot        (или bash /opt/lyubov/deploy/lyubov-vkbot.sh) — ввести ключ доступа сообщества
#   lyubov-vkbot off    — выключить бота
# Ключ вводится здесь, на сервере, и никуда, кроме ВК, не отправляется. Подробно: docs/vk-bot-setup.md.
set -e
. /usr/local/lib/lyubov-env.sh

if [ "${1:-}" = off ]; then
  setenv VK_BOT_TOKEN ""; setenv VK_BOT_GROUP_ID ""
  systemctl restart lyubov
  echo "Бот выключен."; exit 0
fi

echo "Ключ доступа: сообщество ВК → Управление → Работа с API → Ключи доступа → Создать ключ"
echo "(галочки «Управление сообществом» и «Сообщения сообщества»)."
read -r -s -p "Вставьте ключ правой кнопкой мыши и нажмите Enter (ввод не отображается): " T </dev/tty; echo
T=$(printf '%s' "$T" | tr -d '[:space:]')
[ ${#T} -ge 40 ] || { echo "Ключ слишком короткий — похоже, вставилось не всё. Ничего не сохранено, запустите команду ещё раз."; exit 1; }

# Проверяем ключ и включаем Long Poll API с событием «Входящее сообщение».
OUT=$(VK_TOKEN="$T" python3 - <<'PY'
import json, os, sys, urllib.parse, urllib.request
tok = os.environ['VK_TOKEN']
def api(method, **p):
    p.update(access_token=tok, v='5.199')
    data = urllib.parse.urlencode(p).encode()
    with urllib.request.urlopen('https://api.vk.com/method/' + method, data, timeout=20) as r:
        j = json.load(r)
    if 'error' in j:
        raise RuntimeError(f"{j['error'].get('error_code')}: {j['error'].get('error_msg')}")
    return j['response']
try:
    r = api('groups.getById')
    g = (r.get('groups') if isinstance(r, dict) else r)[0]
except Exception as e:
    print('ERR', 'ВК не принял ключ (' + str(e) + '). Это должен быть ключ СООБЩЕСТВА, а не приложения или личный.'); sys.exit()
lp = 'ok'
try:
    api('groups.setLongPollSettings', group_id=g['id'], enabled=1, api_version='5.199', message_new=1)
except Exception as e:
    lp = 'ошибка_' + str(e).split(':')[0].strip().replace(' ', '_')
print('OK', g['id'], lp, g.get('name', ''))
PY
)
case "$OUT" in
  ERR*) echo "${OUT#ERR }"; echo "Ничего не сохранено."; exit 1 ;;
  OK*) ;;
  *) echo "Не удалось связаться с ВК: $OUT"; echo "Ничего не сохранено."; exit 1 ;;
esac
set -- $OUT
GID=$2; LP=$3; shift 3; NAME="$*"
echo "Ключ подходит: сообщество «$NAME» (ID $GID)."
if [ "$LP" != ok ]; then
  echo
  echo "! Long Poll API не включился сам ($LP). Включите вручную:"
  echo "  https://vk.com/club$GID?act=api → вкладка «Long Poll API»: «Long Poll API: Включено», версия API 5.199;"
  echo "  там же «Типы событий» — галочка «Входящее сообщение»."
fi
setenv VK_BOT_TOKEN "$T"; setenv VK_BOT_GROUP_ID "$GID"
systemctl restart lyubov
sleep 2
echo
echo "Готово. Бот «ПАРА» работает."
echo "Проверьте, что в сообществе включены сообщения: https://vk.com/club$GID?act=messages"
echo "и там же «Настройки для бота» → «Возможности ботов: Включены» (тогда у бота будут кнопки)."
echo "Напишите сообществу слово ПАРА — бот спросит две даты."
echo "Если бот молчит, ошибка видна в журнале: journalctl -u lyubov -n 30 | grep vk-бот"
