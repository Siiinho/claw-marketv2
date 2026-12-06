-- 06/12/2026: domínio personalizado de cada mercado (<subdominio>.<domínio base>, ex.: bengala.clawmarket.com.br).
-- Desenho completo: docs/DOMINIO-PERSONALIZADO.md.
--
-- COMO RODAR: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- O app NÃO aplica migração sozinho. É idempotente: pode rodar de novo sem perder nada.
-- Rodar este arquivo NÃO liga nenhum domínio: todo mercado fica com dominio_status = 'pending' e
-- continua só no endereço atual (claw-marketv2.vercel.app/#/<slug>). Quem liga é
-- POST /api/dominio?acao=ativar, depois que o domínio base existir e o DNS wildcard estiver na Vercel.
--
-- O QUE FAZ
--   1. cm_mercados ganha subdominio (ÚNICO), dominio_status ('pending' | 'active'),
--      dominio_gerado_em e dominio_ativado_em. Backfill: cada mercado que já existe ganha
--      subdominio = o próprio endereço (bengala -> bengala), status 'pending'. Ninguém muda de endereço.
--   2. cm_dominio_config (1 linha): domínio base e se está ligado. Só o servidor (service role) lê e grava.
--   3. Cadastro: cm_novo_usuario passa a usar cm_criar_mercado, que gera slug + subdomínio no
--      momento da criação e é seguro contra corrida (UNIQUE no banco + nova tentativa com -2, -3...).
--      Antes, dois cadastros "Mercado X" ao mesmo tempo faziam o segundo FALHAR.
--   4. cm_slug: "&" vira "e", mais acentos (å, ý, ÿ...) e nunca termina em hífen depois do corte.
--   5. Nomes reservados para subdomínio (www, api, admin, app, mail, demo, encarte...).
--   6. Funções: cm_mercado_do_subdominio (site do cliente/middleware, só subdomínio ATIVO),
--      cm_dominio_meu_mercado (painel), cm_dominio_resumo / cm_ativar_dominios /
--      cm_desativar_dominios (só service role, chamadas por /api/dominio).

begin;

-- ---------- 2) configuração do domínio base ----------
create table if not exists public.cm_dominio_config (
  id boolean primary key default true check (id),
  dominio_base text check (dominio_base is null or dominio_base ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'),
  ativo boolean not null default false,
  atualizado_em timestamptz not null default now()
);
insert into public.cm_dominio_config (id) values (true) on conflict (id) do nothing;
alter table public.cm_dominio_config enable row level security;
revoke all on public.cm_dominio_config from anon, authenticated;
grant all on public.cm_dominio_config to service_role;

-- ---------- 1) colunas do mercado ----------
alter table public.cm_mercados add column if not exists subdominio text;
alter table public.cm_mercados add column if not exists dominio_status text not null default 'pending';
alter table public.cm_mercados add column if not exists dominio_gerado_em timestamptz;
alter table public.cm_mercados add column if not exists dominio_ativado_em timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cm_mercados_dominio_status_check') then
    alter table public.cm_mercados add constraint cm_mercados_dominio_status_check check (dominio_status in ('pending', 'active'));
  end if;
  -- rótulo de DNS: 2 a 40 letras minúsculas, números e hífen, sem hífen nas pontas e sem "--"
  if not exists (select 1 from pg_constraint where conname = 'cm_mercados_subdominio_formato') then
    alter table public.cm_mercados add constraint cm_mercados_subdominio_formato check (
      subdominio is null or (subdominio ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])$' and position('--' in subdominio) = 0));
  end if;
end $$;
create unique index if not exists cm_mercados_subdominio_unico on public.cm_mercados (subdominio);

-- ---------- 4) slug ----------
create or replace function public.cm_slug(nome text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(left(trim(both '-' from regexp_replace(
    replace(lower(translate(coalesce(nome, ''),
      'ÁÀÂÃÄÅáàâãäåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñÝýÿ',
      'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnYyy')), '&', ' e '),
    '[^a-z0-9]+', '-', 'g')), 32), '-+$', '')
$$;

-- ---------- 5) reservados (telas do app + subdomínios de infraestrutura) ----------
-- Mesma lista de src/lib/dominio.js (RESERVADOS_ROTA + RESERVADOS_SUBDOMINIO).
create or replace function public.cm_endereco_reservado(p text) returns boolean
language sql immutable set search_path = public as $$
  select p = any (array['encarte','encarte-lista','folhear','whatsapp','login','m','produtos','ofertas','precificacao',
    'cartazes','jornal','relatorios','sustentabilidade','scanner','usuarios','config','mercado','visitas','api','admin',
    'assets','clawmarket','app','site','www','teste','manual','conheca','anuncio','video',
    'termos','privacidade','cookies','assinatura','suporte','planos','vendas','plano',
    'painel','dashboard','conta','contas','auth','mail','email','smtp','imap','pop','pop3','webmail','mx','ns','ns1','ns2',
    'dns','ftp','sftp','ssh','vpn','cdn','static','img','imagens','media','files','arquivos','status','blog','ajuda','help',
    'docs','dev','staging','preview','beta','test','demo','demonstracao','loja','claw','vercel','supabase',
    'autodiscover','autoconfig','_dmarc','localhost'])
$$;

-- Candidato n do endereço: 1 = base; 2 = base-2; ... sempre com até 40 letras.
create or replace function public.cm_endereco_candidato(base text, n int) returns text
language sql immutable set search_path = public as $$
  select case when n <= 1 then base
    else regexp_replace(left(base, 40 - length('-' || n)), '-+$', '') || '-' || n end
$$;

create or replace function public.cm_endereco_formato_ok(p text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])$' and position('--' in p) = 0, false)
$$;

-- O endereço (e o subdomínio igual a ele) está livre? Usado pelo cadastro para avisar na hora.
create or replace function public.cm_endereco_livre(p_endereco text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_endereco ~ '^[a-z0-9][a-z0-9-]{1,39}$'
    and public.cm_endereco_formato_ok(p_endereco)
    and not public.cm_endereco_reservado(p_endereco)
    and not exists (select 1 from public.cm_mercados where id = p_endereco or subdominio = p_endereco)
$$;

-- ---------- 3) criação do mercado (slug + subdomínio), segura contra corrida ----------
-- Tenta base, base-2, base-3... e INSERE direto: quem decide se está livre é a UNIQUE do banco
-- (id e subdominio). Se outro cadastro levou o endereço no mesmo instante, a inserção dá
-- unique_violation, é desfeita só ela (sub-transação) e tenta o próximo número. Nunca trava o
-- cadastro por causa do domínio: sem domínio base ligado, o mercado nasce 'pending' e usa #/<slug>.
create or replace function public.cm_criar_mercado(p_nome text, p_pedido text, p_dono uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  base text := coalesce(nullif(public.cm_slug(p_pedido), ''), nullif(public.cm_slug(p_nome), ''), 'meu-mercado');
  m text;
  n int := 1;
  ligado boolean;
begin
  if length(base) < 2 then base := base || '-mercado'; end if;
  select coalesce(bool_or(c.ativo and c.dominio_base is not null), false) into ligado from public.cm_dominio_config c;
  loop
    m := public.cm_endereco_candidato(base, n);
    if public.cm_endereco_formato_ok(m) and not public.cm_endereco_reservado(m) then
      begin
        insert into public.cm_mercados (id, nome, dono, subdominio, dominio_status, dominio_gerado_em, dominio_ativado_em)
        values (m, left(coalesce(nullif(trim(p_nome), ''), m), 120), p_dono, m,
                case when ligado then 'active' else 'pending' end, now(), case when ligado then now() end);
        if not ligado then
          raise log 'clawmarket dominio: mercado % criado com subdominio pendente (domínio base ainda não ligado); usa #/%', m, m;
        end if;
        return m;
      exception when unique_violation then
        null; -- endereço (ou subdomínio) já é de outro mercado: tenta o próximo número
      end;
    end if;
    n := n + 1;
    if n > 1000 then raise exception 'nao foi possivel gerar o endereco do mercado'; end if;
  end loop;
end $$;
revoke execute on function public.cm_criar_mercado(text, text, uuid) from public, anon, authenticated;

-- Ao criar um login: com mercado_nome cria o mercado (a pessoa é a dona/admin); com convite
-- entra na equipe. Igual à versão em produção (06/12/2026), só que a criação do mercado agora é
-- cm_criar_mercado. trocar_senha continua false, como está em produção.
create or replace function public.cm_novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  u text := lower(coalesce(meta ->> 'usuario', split_part(new.email, '@', 1)));
  nome_mercado text := nullif(trim(meta ->> 'mercado_nome'), '');
  pedido text := nullif(lower(trim(meta ->> 'mercado_endereco')), '');
  conv text := nullif(lower(trim(meta ->> 'convite')), '');
  m text := 'bengala';
  papel_novo text := 'repositor';
  eh_master boolean := false;
begin
  if nome_mercado is not null then
    m := public.cm_criar_mercado(nome_mercado, pedido, new.id);
    papel_novo := 'admin';
  elsif conv is not null then
    select id into m from public.cm_mercados where convite = conv;
    if m is null then raise exception 'convite invalido'; end if;
  else
    eh_master := u = 'admin' and not exists (select 1 from public.cm_perfis where master);
    if eh_master then papel_novo := 'admin'; end if;
  end if;
  insert into public.cm_perfis (id, usuario, nome, papel, master, trocar_senha, mercado_id)
  values (new.id, u, coalesce(meta ->> 'nome', u), papel_novo, eh_master, false, m)
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.cm_novo_usuario() from public, anon, authenticated;

-- ---------- 1b) backfill dos mercados que já existem ----------
-- subdominio = o próprio endereço (se for reservado/ocupado, -2, -3...). Status 'pending'.
-- O lock segura cadastros novos só durante este bloco (milissegundos).
lock table public.cm_mercados in share row exclusive mode;
do $$
declare
  r record;
  base text;
  c text;
  n int;
begin
  for r in select id from public.cm_mercados where subdominio is null order by criado_em, id loop
    base := coalesce(nullif(public.cm_slug(r.id), ''), 'meu-mercado');
    if length(base) < 2 then base := base || '-mercado'; end if;
    n := 1;
    loop
      c := public.cm_endereco_candidato(base, n);
      exit when public.cm_endereco_formato_ok(c) and not public.cm_endereco_reservado(c)
        and not exists (select 1 from public.cm_mercados where subdominio = c or (id = c and id <> r.id));
      n := n + 1;
    end loop;
    update public.cm_mercados set subdominio = c, dominio_gerado_em = coalesce(dominio_gerado_em, now()) where id = r.id;
  end loop;
end $$;

-- ---------- 6) funções ----------
-- Site do cliente/middleware: subdomínio -> id do mercado, SÓ se ele estiver ativo e o domínio
-- base ligado. Senão null (o site mostra "não encontrado"). Não devolve nada além do id.
create or replace function public.cm_mercado_do_subdominio(p_subdominio text) returns text
language sql stable security definer set search_path = public as $$
  select m.id from public.cm_mercados m
  join public.cm_dominio_config c on c.id and c.ativo and c.dominio_base is not null
  where m.subdominio = lower(trim(p_subdominio)) and m.dominio_status = 'active'
$$;
revoke execute on function public.cm_mercado_do_subdominio(text) from public;
grant execute on function public.cm_mercado_do_subdominio(text) to anon, authenticated, service_role;

-- Painel: subdomínio e status do mercado do login (a equipe toda vê; o domínio é público).
-- status 'active' só quando o mercado está ativo E o domínio base está ligado.
create or replace function public.cm_dominio_meu_mercado() returns table (subdominio text, status text)
language sql stable security definer set search_path = public as $$
  select m.subdominio,
    case when m.dominio_status = 'active' and exists (select 1 from public.cm_dominio_config c where c.id and c.ativo and c.dominio_base is not null)
      then 'active' else 'pending' end
  from public.cm_mercados m where m.id = public.cm_meu_mercado()
$$;
revoke execute on function public.cm_dominio_meu_mercado() from public, anon;
grant execute on function public.cm_dominio_meu_mercado() to authenticated;

-- Só servidor (service role, via /api/dominio):
create or replace function public.cm_dominio_resumo() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'dominio_base', (select dominio_base from public.cm_dominio_config where id),
    'ligado', coalesce((select ativo from public.cm_dominio_config where id), false),
    'pendentes', (select count(*) from public.cm_mercados where dominio_status = 'pending'),
    'ativos', (select count(*) from public.cm_mercados where dominio_status = 'active'),
    'sem_subdominio', (select count(*) from public.cm_mercados where subdominio is null))
$$;

create or replace function public.cm_ativar_dominios(p_base text) returns json
language plpgsql security definer set search_path = public as $$
declare v_qtd int;
begin
  update public.cm_dominio_config set dominio_base = lower(trim(p_base)), ativo = true, atualizado_em = now() where id;
  update public.cm_mercados set dominio_status = 'active', dominio_ativado_em = now()
    where dominio_status = 'pending' and subdominio is not null;
  get diagnostics v_qtd = row_count;
  return json_build_object('ativados', v_qtd);
end $$;

create or replace function public.cm_desativar_dominios() returns json
language plpgsql security definer set search_path = public as $$
begin
  update public.cm_dominio_config set ativo = false, atualizado_em = now() where id;
  return json_build_object('ligado', false);
end $$;

revoke execute on function public.cm_dominio_resumo() from public, anon, authenticated;
revoke execute on function public.cm_ativar_dominios(text) from public, anon, authenticated;
revoke execute on function public.cm_desativar_dominios() from public, anon, authenticated;
grant execute on function public.cm_dominio_resumo() to service_role;
grant execute on function public.cm_ativar_dominios(text) to service_role;
grant execute on function public.cm_desativar_dominios() to service_role;

commit;

-- CONFERIR depois de rodar (só leitura):
--   select id, subdominio, dominio_status from public.cm_mercados order by criado_em;   -- subdominio = id, todos pending
--   select * from public.cm_dominio_config;                                                -- ativo = false
--   select public.cm_mercado_do_subdominio('bengala');                                     -- null até ativar
