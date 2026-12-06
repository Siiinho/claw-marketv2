-- Testes da migração 2026-12-06-dominio-personalizado.sql (Postgres local; ver tests/sql/rodar.sh).
-- Cada bloco falha com "FALHOU: ..." se a regra não vale.
\set ON_ERROR_STOP 1
\o /dev/null
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is distinct from true then raise exception 'FALHOU: %', msg; end if; end $$;

-- backfill: todo mercado que existia ganhou subdomínio, pending, e ninguém mudou de endereço
select pg_temp.ok((select count(*) = 0 from cm_mercados where subdominio is null), 'backfill preencheu todos');
select pg_temp.ok((select count(*) = 0 from cm_mercados where dominio_status <> 'pending'), 'backfill deixa pending');
select pg_temp.ok((select subdominio from cm_mercados where id = 'bengala') = 'bengala', 'bengala -> bengala');
select pg_temp.ok((select subdominio from cm_mercados where id = 'mercado-teste-bom-preco') = 'mercado-teste-bom-preco', 'subdominio = id');
select pg_temp.ok((select subdominio from cm_mercados where id = 'demo') = 'demo-2', 'id reservado ganha -2 só no subdomínio');
select pg_temp.ok((select subdominio from cm_mercados where id = 'loja') = 'loja-2', 'loja -> loja-2');
select pg_temp.ok((select count(*) = 4 from cm_perfis where mercado_id in ('mercado-teste-bom-preco','jv-supermercado','demo','loja')), 'perfis antigos intactos');

-- slug
select pg_temp.ok(cm_slug('Pão de Açúcar') = 'pao-de-acucar', 'acentos');
select pg_temp.ok(cm_slug('Silva & Filhos') = 'silva-e-filhos', '& vira e');
select pg_temp.ok(cm_slug('  --Mercado   São José!!  ') = 'mercado-sao-jose', 'símbolos/espaços/hífens');
select pg_temp.ok(cm_slug('!!!') = '', 'só símbolos -> vazio');
select pg_temp.ok(cm_slug('Supermercado Família Ñandú Åsa Ýpsilon') = 'supermercado-familia-nandu-asa-y', 'acentos raros e corte em 32');
select pg_temp.ok(cm_slug('abcdefghijklmnopqrstuvwxyz abcd efgh') = 'abcdefghijklmnopqrstuvwxyz-abcd', 'corte não deixa hífen no fim');
select pg_temp.ok(cm_slug('Mercado 🛒 Bom') = 'mercado-bom', 'emoji vira hífen');

-- cadastro novo: gera slug + subdomínio, pending enquanto o domínio base não está ligado
insert into auth.users (email, raw_user_meta_data) values ('n1@t', '{"usuario":"n1","mercado_nome":"Mercado do Zé"}');
select pg_temp.ok((select subdominio = 'mercado-do-ze' and dominio_status = 'pending' and dominio_gerado_em is not null from cm_mercados where id = 'mercado-do-ze'), 'cadastro gera subdomínio pending');
-- duplicado: -2, -3
insert into auth.users (email, raw_user_meta_data) values ('n2@t', '{"usuario":"n2","mercado_nome":"Mercado do Zé"}');
insert into auth.users (email, raw_user_meta_data) values ('n3@t', '{"usuario":"n3","mercado_nome":"MERCADO DO ZÉ"}');
select pg_temp.ok((select count(*) = 3 from cm_mercados where id in ('mercado-do-ze','mercado-do-ze-2','mercado-do-ze-3')), 'nome duplicado -> -2, -3');
select pg_temp.ok((select mercado_id from cm_perfis p join auth.users u on u.id = p.id where u.email = 'n3@t') = 'mercado-do-ze-3', 'perfil no mercado certo');
-- reservado e vazio
insert into auth.users (email, raw_user_meta_data) values ('r1@t', '{"usuario":"r1","mercado_nome":"WWW"}');
select pg_temp.ok((select mercado_id from cm_perfis p join auth.users u on u.id = p.id where u.email = 'r1@t') = 'www-2', 'reservado www -> www-2');
insert into auth.users (email, raw_user_meta_data) values ('r2@t', '{"usuario":"r2","mercado_nome":"API"}');
select pg_temp.ok((select mercado_id from cm_perfis p join auth.users u on u.id = p.id where u.email = 'r2@t') = 'api-2', 'reservado api -> api-2');
insert into auth.users (email, raw_user_meta_data) values ('v1@t', '{"usuario":"v1","mercado_nome":"!!! ###"}');
select pg_temp.ok((select mercado_id from cm_perfis p join auth.users u on u.id = p.id where u.email = 'v1@t') = 'meu-mercado', 'só símbolos -> meu-mercado');
insert into auth.users (email, raw_user_meta_data) values ('v2@t', '{"usuario":"v2","mercado_nome":"X"}');
select pg_temp.ok((select mercado_id from cm_perfis p join auth.users u on u.id = p.id where u.email = 'v2@t') = 'x-mercado', 'uma letra -> x-mercado');
-- endereço pedido no cadastro vale (como hoje)
insert into auth.users (email, raw_user_meta_data) values ('p1@t', '{"usuario":"p1","mercado_nome":"Qualquer","mercado_endereco":"meu-endereco"}');
select pg_temp.ok((select subdominio from cm_mercados where id = 'meu-endereco') = 'meu-endereco', 'endereço pedido');
-- não colide com subdomínio de outro: "Demo 2" -> id demo-2 já é subdomínio do mercado "demo"
insert into auth.users (email, raw_user_meta_data) values ('k1@t', '{"usuario":"k1","mercado_nome":"Demo 2"}');
select pg_temp.ok((select mercado_id from cm_perfis p join auth.users u on u.id = p.id where u.email = 'k1@t') = 'demo-2-2', 'colisão com subdomínio existente -> próximo número');
-- nome comprido: base 32 + sufixo, sempre <= 40
insert into auth.users (email, raw_user_meta_data) values ('l1@t', '{"usuario":"l1","mercado_nome":"Supermercado Muito Grande e Comprido da Esquina"}');
insert into auth.users (email, raw_user_meta_data) values ('l2@t', '{"usuario":"l2","mercado_nome":"Supermercado Muito Grande e Comprido da Esquina"}');
select pg_temp.ok((select count(*) = 2 from cm_mercados where id like 'supermercado-muito-grande-e-comp%' and length(id) <= 40), 'nome longo + sufixo dentro de 40');
-- unicidade no banco: subdomínio repetido é recusado pela UNIQUE
do $$ begin
  begin
    insert into cm_mercados (id, nome, subdominio) values ('outro-id', 'x', 'bengala');
    raise exception 'FALHOU: UNIQUE de subdominio não barrou';
  exception when unique_violation then null; end;
end $$;
-- formato inválido recusado
do $$ begin
  begin
    update cm_mercados set subdominio = 'com--hifen' where id = 'loja';
    raise exception 'FALHOU: CHECK de formato não barrou';
  exception when check_violation then null; end;
end $$;
-- cm_endereco_livre conhece subdomínios
select pg_temp.ok(cm_endereco_livre('demo-2') = false, 'endereço livre olha subdomínio');
select pg_temp.ok(cm_endereco_livre('mercado-novo-livre') = true, 'endereço livre');
select pg_temp.ok(cm_endereco_livre('www') = false, 'reservado não está livre');

-- antes de ligar: nenhum subdomínio responde (site mostra não encontrado; usa #/slug)
select pg_temp.ok(cm_mercado_do_subdominio('bengala') is null, 'pending não responde');
-- ligar
select cm_ativar_dominios('clawmarket.com.br');
select pg_temp.ok(cm_mercado_do_subdominio('bengala') = 'bengala', 'ativo responde o próprio mercado');
select pg_temp.ok(cm_mercado_do_subdominio('demo-2') = 'demo', 'subdomínio com sufixo -> mercado certo');
select pg_temp.ok(cm_mercado_do_subdominio('BENGALA ') = 'bengala', 'maiúscula/espaço');
select pg_temp.ok(cm_mercado_do_subdominio('nao-existe') is null, 'desconhecido -> null');
-- depois de ligado, cadastro novo já nasce active
insert into auth.users (email, raw_user_meta_data) values ('z1@t', '{"usuario":"z1","mercado_nome":"Mercado Novo Ligado"}');
select pg_temp.ok((select dominio_status = 'active' and dominio_ativado_em is not null from cm_mercados where id = 'mercado-novo-ligado'), 'cadastro depois de ligar já é active');
-- um mercado desativado sozinho deixa de responder
update cm_mercados set dominio_status = 'pending' where id = 'loja';
select pg_temp.ok(cm_mercado_do_subdominio('loja-2') is null, 'mercado pending não responde');
-- desligar tudo
select cm_desativar_dominios();
select pg_temp.ok(cm_mercado_do_subdominio('bengala') is null, 'desligado -> ninguém responde');
select pg_temp.ok((select count(*) from cm_mercados where id = 'bengala') = 1, 'desligar não apaga nada');

-- permissões: anon só chama cm_mercado_do_subdominio; não chama ativar nem lê a config
select pg_temp.ok(has_function_privilege('anon', 'public.cm_mercado_do_subdominio(text)', 'execute'), 'anon lê subdomínio');
select pg_temp.ok(not has_function_privilege('anon', 'public.cm_ativar_dominios(text)', 'execute'), 'anon não ativa');
select pg_temp.ok(not has_function_privilege('authenticated', 'public.cm_ativar_dominios(text)', 'execute'), 'logado não ativa');
select pg_temp.ok(not has_function_privilege('anon', 'public.cm_criar_mercado(text,text,uuid)', 'execute'), 'anon não cria mercado direto');
select pg_temp.ok(not has_table_privilege('anon', 'public.cm_dominio_config', 'select'), 'anon não lê config');
select pg_temp.ok(not has_table_privilege('authenticated', 'public.cm_dominio_config', 'select'), 'logado não lê config');
\o
\pset tuples_only on
select 'dominio.test.sql: TODOS OS TESTES PASSARAM' as resultado;
