#!/bin/sh
# Executar na raiz do projeto, com o serviço db saudável.
set -eu
umask 077
mkdir -p backups
destino="backups/fut_manager_$(date -u +%Y%m%dT%H%M%SZ).sql"
test ! -e "$destino"
temporario=$(mktemp backups/.dump-XXXXXX)
trap 'rm -f "$temporario"' EXIT
docker compose --env-file deploy/.env -f compose.yaml exec -T db sh -ec '
  MYSQL_PWD="$MYSQL_PASSWORD" exec mysqldump -u fut --single-transaction --no-tablespaces \
    --skip-add-drop-table --set-gtid-purged=OFF --default-character-set=utf8mb4 fut_manager
' > "$temporario"
grep -q 'CREATE TABLE `accounts`' "$temporario"
grep -q 'CREATE TABLE `match_history`' "$temporario"
mv "$temporario" "$destino"
echo "$destino"
