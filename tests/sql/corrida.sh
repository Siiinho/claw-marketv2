#!/usr/bin/env bash
# Corrida: vários cadastros com o MESMO nome ao mesmo tempo. Nenhum pode falhar e cada um
# ganha um endereço diferente (corrida-x, corrida-x-2, ...). Antes da migração o 2º falhava.
set -euo pipefail
D="psql -v ON_ERROR_STOP=1 -q -X -d cm_teste_dominio"
# 1) transação A segura "corrida-x" por 2 s; B tenta o mesmo nome no meio e precisa esperar e ir para -2
$D -c "begin; insert into auth.users (email, raw_user_meta_data) values ('ca@t', '{\"usuario\":\"ca\",\"mercado_nome\":\"Corrida X\"}'); select pg_sleep(2); commit;" &
A=$!
sleep 0.5
$D -c "insert into auth.users (email, raw_user_meta_data) values ('cb@t', '{\"usuario\":\"cb\",\"mercado_nome\":\"Corrida X\"}');"
wait $A
# 2) 12 cadastros em paralelo
pids=()
for i in $(seq 1 12); do
  $D -c "insert into auth.users (email, raw_user_meta_data) values ('p$i@corrida', '{\"usuario\":\"par$i\",\"mercado_nome\":\"Paralelo Y\"}');" & pids+=($!)
done
falhas=0; for p in "${pids[@]}"; do wait "$p" || falhas=$((falhas+1)); done
[ "$falhas" = 0 ] || { echo "FALHOU: $falhas cadastros paralelos falharam"; exit 1; }
$D -At -c "select case when
  (select mercado_id from cm_perfis p join auth.users u on u.id = p.id where u.email = 'ca@t') = 'corrida-x' and
  (select mercado_id from cm_perfis p join auth.users u on u.id = p.id where u.email = 'cb@t') = 'corrida-x-2' and
  (select count(distinct p.mercado_id) from cm_perfis p join auth.users u on u.id = p.id where u.email like '%@corrida') = 12 and
  (select count(*) from cm_mercados where id ~ '^paralelo-y(-[0-9]+)?$' and subdominio = id) = 12
  then 'corrida.sh: OK (A=corrida-x, B=corrida-x-2, 12 paralelos com 12 endereços diferentes)' else 'FALHOU: corrida' end" | tee /dev/stderr | grep -q '^corrida.sh: OK'
