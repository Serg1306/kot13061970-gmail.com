#!/usr/bin/env bash
# Telegram-бот «ПАРА» с калькулятором (server/tgbot.mjs). Запуск на сервере:
#   lyubov-tgbot        (или bash /opt/lyubov/deploy/lyubov-tgbot.sh) — ввести ключ бота от @BotFather
#   lyubov-tgbot off    — выключить бота
# Ключ вводится здесь, на сервере, и никуда, кроме Telegram, не отправляется. Подробно: docs/tg-bot-setup.md.
set -e
. /usr/local/lib/lyubov-env.sh

if [ "${1:-}" = off ]; then
  setenv TG_BOT_TOKEN ""
  systemctl restart lyubov
  echo "Telegram-бот выключен."; exit 0
fi

echo "Ключ бота: Telegram → @BotFather → /mybots → ваш бот → API Token (строка вида 123456789:AA...)."
read -r -s -p "Вставьте ключ правой кнопкой мыши и нажмите Enter (ввод не отображается): " T </dev/tty; echo
T=$(printf '%s' "$T" | tr -d '[:space:]')
printf '%s' "$T" | grep -Eq '^[0-9]+:[A-Za-z0-9_-]{20,}$' || { echo "Это не похоже на ключ бота (нужно «цифры:буквы»). Ничего не сохранено."; exit 1; }

# Проверяем ключ: Telegram должен узнать бота. Заодно убираем вебхук — бот забирает сообщения сам (getUpdates).
OUT=$(TG_TOKEN="$T" python3 - <<'PY'
import json, os, urllib.request
tok = os.environ['TG_TOKEN']
def api(method, **p):
    req = urllib.request.Request(f'https://api.telegram.org/bot{tok}/{method}', json.dumps(p).encode(), {'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        return json.load(e)
me = api('getMe')
if not me.get('ok'):
    print('ERR', 'Telegram не принял ключ (' + str(me.get('description')) + '). Скопируйте его заново в @BotFather → /mybots → API Token.')
else:
    api('deleteWebhook')
    print('OK', me['result'].get('username', ''))
PY
)
case "$OUT" in
  ERR*) echo "${OUT#ERR }"; echo "Ничего не сохранено."; exit 1 ;;
  OK*) ;;
  *) echo "Не удалось связаться с Telegram: $OUT"; echo "Ничего не сохранено."; exit 1 ;;
esac
NAME=${OUT#OK }
echo "Ключ подходит: бот @$NAME."
setenv TG_BOT_TOKEN "$T"
systemctl restart lyubov
sleep 2
echo
echo "Готово. Бот работает: https://t.me/$NAME"
echo "Откройте его и нажмите «Запустить» — появится кнопка «Открыть калькулятор»; кнопка «Калькулятор» есть и в меню бота."
echo "Если бот молчит, ошибка видна в журнале: journalctl -u lyubov -n 30 | grep tg-бот"
