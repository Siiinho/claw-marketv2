#!/usr/bin/env bash
# Testa a migração do domínio num Postgres LOCAL (nunca no Supabase de produção).
# Uso: PGHOST=/tmp PGPORT=5432 PGUSER=postgres bash tests/sql/rodar.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
P="psql -v ON_ERROR_STOP=1 -q -X"
$P -c "drop database if exists cm_teste_dominio" -c "create database cm_teste_dominio"
D="$P -d cm_teste_dominio"
for f in tests/sql/supabase-stub.sql supabase/clawmarket.sql supabase/migracao-seguranca-multi-mercado.sql \
         supabase/2026-12-04-seguranca-convite.sql tests/sql/antes-seed.sql \
         supabase/2026-12-06-dominio-personalizado.sql supabase/2026-12-06-dominio-personalizado.sql; do
  $D -f "$f" >/dev/null 2>&1 || { echo "erro em $f"; $D -f "$f"; exit 1; }
done
$D -f tests/sql/dominio.test.sql
bash tests/sql/corrida.sh
