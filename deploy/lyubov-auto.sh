#!/bin/sh
# Автообновление сайта (31.12.2026, по решению владельца): раз в 10 минут сервер сам ставит новую версию из ветки.
# Включить:  sudo bash /opt/lyubov/deploy/lyubov-auto.sh
# Выключить: sudo rm /etc/cron.d/lyubov-auto
# Журнал:    /var/log/lyubov-auto.log
# Копию базы перед обновлением делает lyubov-update. Если сайт после обновления не ответил — возвращаем прежнюю версию
# и больше эту неудачную не ставим, пока в ветке не появится следующая.
set -e
[ "$(id -u)" = 0 ] || { echo "Запустите от имени root (через sudo)."; exit 1; }

cat > /usr/local/bin/lyubov-auto <<'EOF'
#!/bin/sh
APP="${LYUBOV_APP:-/opt/lyubov}"
BRANCH="${LYUBOV_BRANCH:-claude/keen-lamport-4oxlbx}"
UPDATE="${LYUBOV_UPDATE:-/usr/local/bin/lyubov-update}"
URL="${LYUBOV_URL:-http://127.0.0.1:8080/api/config}"
STATE="${LYUBOV_STATE:-/var/lib/lyubov-auto}"
RESTART="${LYUBOV_RESTART:-systemctl restart lyubov}"
TRIES="${LYUBOV_TRIES:-30}"
export HOME="${HOME:-/root}"
mkdir -p "$STATE"
exec 9>"$STATE/lock"
flock -n 9 || exit 0
say() { echo "$(date '+%d.%m.%Y %H:%M:%S') $*"; }
alive() { i=0; while [ "$i" -lt "$TRIES" ]; do curl -fsS -m 5 "$URL" >/dev/null 2>&1 && return 0; i=$((i+1)); sleep 2; done; return 1; }
git -C "$APP" fetch -q origin "$BRANCH" 2>/dev/null || exit 0
OLD=$(git -C "$APP" rev-parse HEAD) || exit 1
NEW=$(git -C "$APP" rev-parse FETCH_HEAD) || exit 1
[ "$OLD" = "$NEW" ] && exit 0
[ "$(cat "$STATE/bad" 2>/dev/null)" = "$NEW" ] && exit 0
say "новая версия $NEW, сейчас $OLD"
if "$UPDATE" && alive; then say "обновлено, сайт отвечает"; exit 0; fi
echo "$NEW" > "$STATE/bad"
say "НЕ ПОЛУЧИЛОСЬ, возвращаю $OLD"
git -C "$APP" reset -q --hard "$OLD"
[ -n "$LYUBOV_APP" ] || chown -R lyubov:lyubov "$APP"
$RESTART
if alive; then say "прежняя версия работает"; else say "ВНИМАНИЕ: сайт не отвечает"; fi
exit 1
EOF
chmod 755 /usr/local/bin/lyubov-auto
curl -fsS -m 10 --retry 15 --retry-delay 2 --retry-connrefused http://127.0.0.1:8080/api/config >/dev/null || { echo "Сайт не отвечает на порту 8080, автообновление НЕ включено."; exit 1; }
printf 'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n*/10 * * * * root /usr/local/bin/lyubov-auto >> /var/log/lyubov-auto.log 2>&1\n' > /etc/cron.d/lyubov-auto
chmod 644 /etc/cron.d/lyubov-auto
systemctl is-active --quiet cron || { echo "Служба cron не работает, автообновление НЕ включено."; exit 1; }
echo "АВТООБНОВЛЕНИЕ ВКЛЮЧЕНО"
