#!/usr/bin/env bash
# Бот Telegram и Mini App «Калькулятор совместимости». Запуск на сервере:
#   bash /opt/lyubov/deploy/lyubov-telegram.sh                       — ввести токен бота от @BotFather и настроить бота
#   bash /opt/lyubov/deploy/lyubov-telegram.sh miniapp                — отметить, что в @BotFather включён Main Mini App
#   bash /opt/lyubov/deploy/lyubov-telegram.sh knopka <ссылка на пост> — добавить кнопку «💞 Проверить совместимость» под пост канала
# Токен вводится здесь, на сервере, не отображается и никуда, кроме api.telegram.org, не отправляется.
set -e
. /usr/local/lib/lyubov-env.sh
APP=/opt/lyubov
# Короткая команда lyubov-telegram (ставится при первом запуске).
if [ ! -x /usr/local/bin/lyubov-telegram ]; then
  printf '#!/bin/sh\nexec bash %s/deploy/lyubov-telegram.sh "$@"\n' "$APP" > /usr/local/bin/lyubov-telegram && chmod +x /usr/local/bin/lyubov-telegram
fi

case "${1:-}" in
  knopka|button)
    [ -n "${2:-}" ] || { echo "Укажите ссылку на пост: lyubov-telegram knopka https://t.me/kanal/123"; exit 1; }
    ENV_FILE="$ENV_FILE" node "$APP/deploy/tg-bot.mjs" button "$2" "${3:-💞 Проверить совместимость}"
    exit $? ;;
  miniapp)
    setenv TG_MAIN_APP 1
    U=$(grep '^TG_BOT_USERNAME=' "$ENV_FILE" | cut -d= -f2-)
    echo "Готово. Ссылка, которая открывает калькулятор сразу поверх Telegram:"
    echo "  https://t.me/$U?startapp"
    echo "Кнопки под постами (lyubov-telegram knopka …) теперь ведут на неё."
    exit 0 ;;
esac

echo "Токен выдаёт @BotFather после создания бота (строка вида 123456789:AAH...)."
read -r -s -p "Вставьте токен (правая кнопка мыши; ввод не отображается) и нажмите Enter: " T </dev/tty; echo
T=$(printf '%s' "$T" | tr -d '[:space:]')
if ! printf '%s' "$T" | grep -Eq '^[0-9]{6,12}:[A-Za-z0-9_-]{30,}$'; then
  echo "Это не похоже на токен бота (цифры, двоеточие и ~35 символов). Ничего не сохранено."; exit 1
fi
OLD=$(grep '^TG_BOT_TOKEN=' "$ENV_FILE" | cut -d= -f2- || true)
setenv TG_BOT_TOKEN "$T"
if ! NAME=$(ENV_FILE="$ENV_FILE" node "$APP/deploy/tg-bot.mjs" check); then
  setenv TG_BOT_TOKEN "$OLD"
  echo "Telegram не принял токен. Проверьте его в @BotFather (/mybots → бот → API Token). Ничего не изменено."; exit 1
fi
setenv TG_BOT_USERNAME "$NAME"
grep -q '^TG_WEBHOOK_SECRET=.\+' "$ENV_FILE" || setenv TG_WEBHOOK_SECRET "$(openssl rand -hex 24)"
systemctl restart lyubov
sleep 2
ENV_FILE="$ENV_FILE" node "$APP/deploy/tg-bot.mjs" setup
echo
echo "Готово. Бот: https://t.me/$NAME"
echo "Калькулятор в Telegram открывается кнопкой «💞 Совместимость» слева от поля ввода и по /start."
echo "Дальше: в @BotFather включите Main Mini App (инструкция в чате), затем: lyubov-telegram miniapp"
