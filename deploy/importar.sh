#!/bin/sh
# Somente para a primeira importação em banco vazio. Use um dump confiável.
set -eu
arquivo=${1:?Informe o caminho do backup SQL}
test -s "$arquivo"
grep -q 'CREATE TABLE `accounts`' "$arquivo"
grep -q 'CREATE TABLE `group_invites`' "$arquivo"
compose() {
    docker compose --env-file deploy/.env -f compose.yaml "$@"
}
api=$(compose ps --status running -q api)
if [ -n "$api" ]; then
    echo "Interrompa a API antes da importação." >&2
    exit 1
fi
compose up -d --wait db
consulta() {
    compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysql -N -B -u fut fut_manager'
}
tabelas=$(echo 'SHOW TABLES' | consulta)
if [ -n "$tabelas" ]; then
    echo "O banco de destino contém tabelas. Importação cancelada." >&2
    exit 1
fi
consulta < "$arquivo"
# As sessões e códigos emitidos na máquina anterior não devem migrar.
echo 'DELETE FROM login_sessions;' | consulta
desafios=$(echo "SHOW TABLES LIKE 'email_challenges'" | consulta)
if [ -n "$desafios" ]; then
    echo 'DELETE FROM email_challenges;' | consulta
fi
compose run --rm --no-deps api python prepare_db.py
echo "Confira os registros importados antes de iniciar a aplicação."
