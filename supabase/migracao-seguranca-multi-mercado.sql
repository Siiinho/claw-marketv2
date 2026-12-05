-- ClawMarket — migração de segurança (auditoria de 04/12/2026)
-- =====================================================================================
-- O QUE FAZ
--   1. Isolamento por mercado: cada login só lê e grava as linhas do PRÓPRIO mercado
--      (cm_itens, cm_perfis, cm_visitas, cm_assinaturas). Some toda política using(true).
--   2. Senha padrão: o login master nasce com trocar_senha = true e o master atual é
--      obrigado a trocar a senha no próximo acesso.
--   3. cm_mercados só é lido pelo dono do mercado (ou administrador dele); cm_assinaturas
--      só é gravado pelo servidor (service role), nunca pelo app.
--
-- COMO RODAR
--   Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
--   O app NÃO aplica migração sozinho. Rode em produção depois de supabase/clawmarket.sql
--   (instalação nova) ou direto (banco que já existe).
--   É idempotente: pode rodar de novo sem perder dados. Única consequência de rodar de novo:
--   o login master volta a ser obrigado a trocar a senha no próximo acesso.
-- =====================================================================================

begin;

-- ---------- mercados ----------
create table if not exists public.cm_mercados (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  nome text not null,
  dono uuid references auth.users (id) on delete set null,
  convite text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 6),
  criado_em timestamptz not null default now()
);

-- ---------- assinaturas (gravadas só pelo servidor, depois do Mercado Pago) ----------
create table if not exists public.cm_assinaturas (
  mercado_id text primary key references public.cm_mercados (id) on delete cascade,
  plano text not null default 'rede' check (plano in ('essencial', 'profissional', 'rede')),
  status text not null default 'teste' check (status in ('teste', 'ativa', 'pendente', 'atrasada', 'cancelada', 'cortesia')),
  ciclo text check (ciclo in ('mensal', 'anual')),
  atual_ate timestamptz,
  email_pagador text,
  mp_assinatura_id text,
  mp_ultimo_pagamento text,
  atualizado_em timestamptz not null default now()
);
alter table public.cm_assinaturas add column if not exists mercado_id text;

-- Mercado novo ganha 7 dias de teste; o Bengala é cortesia.
create or replace function public.cm_teste_gratis() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.cm_assinaturas (mercado_id, plano, status, atual_ate)
  values (new.id, 'rede', case when new.id = 'bengala' then 'cortesia' else 'teste' end,
          case when new.id = 'bengala' then null else now() + interval '7 days' end)
  on conflict (mercado_id) do nothing;
  return new;
end $$;
drop trigger if exists cm_mercados_teste_gratis on public.cm_mercados;
create trigger cm_mercados_teste_gratis after insert on public.cm_mercados
  for each row execute function public.cm_teste_gratis();

-- O primeiro cliente: todas as linhas antigas são dele (padrão 'bengala').
insert into public.cm_mercados (id, nome) values ('bengala', 'Bengala Supermercado') on conflict (id) do nothing;

-- ---------- coluna mercado_id em todas as tabelas de dados ----------
alter table public.cm_itens   add column if not exists mercado_id text not null default 'bengala';
alter table public.cm_perfis  add column if not exists mercado_id text not null default 'bengala';
alter table public.cm_visitas add column if not exists mercado_id text not null default 'bengala';
create index if not exists cm_itens_mercado on public.cm_itens (mercado_id);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cm_itens_mercado_id_fkey') then
    alter table public.cm_itens add constraint cm_itens_mercado_id_fkey foreign key (mercado_id) references public.cm_mercados (id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cm_perfis_mercado_id_fkey') then
    alter table public.cm_perfis add constraint cm_perfis_mercado_id_fkey foreign key (mercado_id) references public.cm_mercados (id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cm_visitas_mercado_id_fkey') then
    alter table public.cm_visitas add constraint cm_visitas_mercado_id_fkey foreign key (mercado_id) references public.cm_mercados (id);
  end if;
  -- visitas contam por dia, página E mercado
  if not exists (select 1 from pg_constraint where conname = 'cm_visitas_pkey'
                 and pg_get_constraintdef(oid) like '%mercado_id%') then
    alter table public.cm_visitas drop constraint if exists cm_visitas_pkey;
    alter table public.cm_visitas add constraint cm_visitas_pkey primary key (dia, pagina, mercado_id);
  end if;
end $$;

-- ---------- funções ----------
-- Mercado do login atual: auth.uid() -> cm_perfis.mercado_id (null para quem não tem perfil).
create or replace function public.cm_meu_mercado() returns text
language sql stable security definer set search_path = public as $$
  select mercado_id from public.cm_perfis where id = auth.uid()
$$;

create or replace function public.cm_eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cm_perfis where id = auth.uid() and papel = 'admin')
$$;

-- Nome do mercado do login (a equipe vê o nome; o código de convite fica só com o dono/admin).
create or replace function public.cm_nome_meu_mercado() returns text
language sql stable security definer set search_path = public as $$
  select m.nome from public.cm_mercados m where m.id = public.cm_meu_mercado()
$$;

-- Hora, autor e mercado de cada gravação vêm do banco, não do aparelho.
create or replace function public.cm_carimbo() returns trigger
language plpgsql set search_path = public as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  new.mercado_id := coalesce(public.cm_meu_mercado(), new.mercado_id, 'bengala');
  return new;
end $$;
drop trigger if exists cm_itens_carimbo on public.cm_itens;
create trigger cm_itens_carimbo before insert or update on public.cm_itens
  for each row execute function public.cm_carimbo();

create or replace function public.cm_slug(nome text) returns text
language sql immutable set search_path = public as $$
  select left(trim(both '-' from regexp_replace(lower(translate(coalesce(nome, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇñÑ', 'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuucnn')), '[^a-z0-9]+', '-', 'g')), 32)
$$;

create or replace function public.cm_endereco_reservado(p text) returns boolean
language sql immutable set search_path = public as $$
  select p = any (array['encarte','encarte-lista','folhear','whatsapp','login','m','produtos','ofertas','precificacao',
    'cartazes','jornal','relatorios','sustentabilidade','scanner','usuarios','config','mercado','visitas','api','admin',
    'assets','clawmarket','app','site','www','teste','manual','conheca','anuncio','video',
    'termos','privacidade','cookies','assinatura','suporte','planos','vendas','plano'])
$$;

create or replace function public.cm_endereco_livre(p_endereco text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_endereco ~ '^[a-z0-9][a-z0-9-]{1,39}$'
    and not public.cm_endereco_reservado(p_endereco)
    and not exists (select 1 from public.cm_mercados where id = p_endereco)
$$;

create or replace function public.cm_convite_mercado(p_convite text) returns text
language sql stable security definer set search_path = public as $$
  select nome from public.cm_mercados where convite = lower(trim(p_convite))
$$;

-- Ao criar um login: com mercado_nome cria o mercado (a pessoa é a dona/admin); com convite
-- entra na equipe. O login master ("admin", só se ainda não houver master) nasce OBRIGADO a
-- trocar a senha (trocar_senha = true): o app bloqueia tudo até a troca.
create or replace function public.cm_novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  u text := lower(coalesce(meta ->> 'usuario', split_part(new.email, '@', 1)));
  nome_mercado text := nullif(trim(meta ->> 'mercado_nome'), '');
  pedido text := nullif(lower(trim(meta ->> 'mercado_endereco')), '');
  conv text := nullif(lower(trim(meta ->> 'convite')), '');
  m text := 'bengala';
  base text;
  n int := 1;
  papel_novo text := 'repositor';
  eh_master boolean := false;
begin
  if nome_mercado is not null then
    base := coalesce(nullif(public.cm_slug(coalesce(pedido, nome_mercado)), ''), 'mercado');
    if length(base) < 2 then base := base || '-mercado'; end if;
    m := base;
    while public.cm_endereco_reservado(m) or exists (select 1 from public.cm_mercados where id = m) loop
      n := n + 1; m := left(base, 28) || '-' || n;
    end loop;
    insert into public.cm_mercados (id, nome, dono) values (m, left(nome_mercado, 120), new.id);
    papel_novo := 'admin';
  elsif conv is not null then
    select id into m from public.cm_mercados where convite = conv;
    if m is null then raise exception 'convite invalido'; end if;
  else
    eh_master := u = 'admin' and not exists (select 1 from public.cm_perfis where master);
    if eh_master then papel_novo := 'admin'; end if;
  end if;
  insert into public.cm_perfis (id, usuario, nome, papel, master, trocar_senha, mercado_id)
  values (new.id, u, coalesce(meta ->> 'nome', u), papel_novo, eh_master, eh_master, m)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists cm_ao_criar_usuario on auth.users;
create trigger cm_ao_criar_usuario after insert on auth.users
  for each row execute function public.cm_novo_usuario();

-- O próprio login avisa que já trocou a senha.
create or replace function public.cm_senha_trocada() returns void
language sql security definer set search_path = public as $$
  update public.cm_perfis set trocar_senha = false where id = auth.uid()
$$;

-- Visitas do site do cliente (chamado sem login), contadas por mercado.
create or replace function public.cm_registrar_visita(p_pagina text, p_novo boolean, p_mercado text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_pagina text := left(coalesce(nullif(p_pagina, ''), 'encarte'), 30);
  v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
  v_mercado text := coalesce(nullif(p_mercado, ''), 'bengala');
begin
  if v_pagina !~ '^[a-z-]+$' then return; end if;
  if not exists (select 1 from public.cm_mercados where id = v_mercado) then return; end if;
  insert into public.cm_visitas (dia, pagina, mercado_id, visitantes, aberturas)
  values (v_dia, v_pagina, v_mercado, case when p_novo then 1 else 0 end, 1)
  on conflict (dia, pagina, mercado_id) do update
    set aberturas = cm_visitas.aberturas + 1,
        visitantes = cm_visitas.visitantes + case when p_novo then 1 else 0 end;
end;
$$;
create or replace function public.cm_registrar_visita(p_pagina text, p_novo boolean)
returns void language sql security definer set search_path = public as $$
  select public.cm_registrar_visita(p_pagina, p_novo, 'bengala')
$$;

-- ---------- senha padrão do master ----------
-- O master atual é obrigado a trocar a senha no próximo acesso (a tela de troca já existe).
update public.cm_perfis set trocar_senha = true where master and not trocar_senha;

-- ---------- RLS ----------
alter table public.cm_mercados    enable row level security;
alter table public.cm_assinaturas enable row level security;
alter table public.cm_itens       enable row level security;
alter table public.cm_perfis      enable row level security;
alter table public.cm_visitas     enable row level security;

-- Apaga TODAS as políticas atuais destas tabelas (inclusive as antigas using(true)) e cria
-- de novo só as políticas por mercado abaixo.
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('cm_mercados', 'cm_assinaturas', 'cm_itens', 'cm_perfis', 'cm_visitas')
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- cm_itens: o login lê/grava só as linhas do próprio mercado. Mercados que não são o Bengala
-- gravam ids "<mercado>~<id>" (ver src/lib/nuvem.js); a regra impede ocupar ids de outro mercado.
create policy "itens: mercado le" on public.cm_itens for select to authenticated
  using (mercado_id = public.cm_meu_mercado());
create policy "itens: mercado grava" on public.cm_itens for insert to authenticated
  with check (mercado_id = public.cm_meu_mercado()
              and (mercado_id = 'bengala' or id like mercado_id || '~%'));
create policy "itens: mercado atualiza" on public.cm_itens for update to authenticated
  using (mercado_id = public.cm_meu_mercado())
  with check (mercado_id = public.cm_meu_mercado()
              and (mercado_id = 'bengala' or id like mercado_id || '~%'));
-- Exceção pública: o cliente (sem login) só lê o encarte publicado e não excluído.
create policy "itens: cliente le o encarte" on public.cm_itens for select to anon
  using (colecao = 'encarte' and not excluido);

-- cm_perfis: a equipe vê só os perfis do próprio mercado; só o admin do mercado muda a função.
create policy "perfis: mercado le" on public.cm_perfis for select to authenticated
  using (mercado_id = public.cm_meu_mercado());
create policy "perfis: admin do mercado muda" on public.cm_perfis for update to authenticated
  using (public.cm_eh_admin() and mercado_id = public.cm_meu_mercado())
  with check (public.cm_eh_admin() and mercado_id = public.cm_meu_mercado() and (master = false or papel = 'admin'));

-- cm_visitas: só as do próprio mercado (quem grava é cm_registrar_visita).
create policy "visitas: mercado le" on public.cm_visitas for select to authenticated
  using (mercado_id = public.cm_meu_mercado());

-- cm_mercados: só o dono do mercado (ou um administrador dele) lê a linha, com o convite.
-- A equipe lê só o nome, por cm_nome_meu_mercado(). Ninguém grava pelo app.
create policy "mercados: dono le" on public.cm_mercados for select to authenticated
  using (dono = auth.uid() or (id = public.cm_meu_mercado() and public.cm_eh_admin()));

-- cm_assinaturas: o mercado lê o próprio plano; NÃO há política de gravação: só o servidor
-- (service role, que ignora RLS) grava, depois de conferir o pagamento no Mercado Pago.
create policy "assinaturas: mercado le" on public.cm_assinaturas for select to authenticated
  using (mercado_id = public.cm_meu_mercado());

-- ---------- permissões (o mínimo que o app usa) ----------
revoke all on public.cm_mercados, public.cm_assinaturas, public.cm_itens, public.cm_perfis, public.cm_visitas from anon, authenticated;
grant select on public.cm_itens to anon;
grant select, insert, update on public.cm_itens to authenticated;
grant select on public.cm_perfis to authenticated;
grant update (papel) on public.cm_perfis to authenticated;
grant select on public.cm_visitas to authenticated;
grant select on public.cm_mercados to authenticated;
grant select on public.cm_assinaturas to authenticated;
grant all on public.cm_mercados, public.cm_assinaturas, public.cm_itens, public.cm_perfis, public.cm_visitas to service_role;

-- Funções: internas não são chamáveis pelo app; as públicas só pelo que precisam.
revoke execute on function public.cm_novo_usuario() from public, anon, authenticated;
revoke execute on function public.cm_teste_gratis() from public, anon, authenticated;
revoke execute on function public.cm_carimbo() from public, anon, authenticated;
revoke execute on function public.cm_meu_mercado() from public, anon;
revoke execute on function public.cm_eh_admin() from public, anon;
revoke execute on function public.cm_nome_meu_mercado() from public, anon;
revoke execute on function public.cm_senha_trocada() from public, anon;
grant execute on function public.cm_meu_mercado() to authenticated;
grant execute on function public.cm_eh_admin() to authenticated;
grant execute on function public.cm_nome_meu_mercado() to authenticated;
grant execute on function public.cm_senha_trocada() to authenticated;
revoke execute on function public.cm_registrar_visita(text, boolean) from public;
revoke execute on function public.cm_registrar_visita(text, boolean, text) from public;
grant execute on function public.cm_registrar_visita(text, boolean) to anon, authenticated;
grant execute on function public.cm_registrar_visita(text, boolean, text) to anon, authenticated;
revoke execute on function public.cm_convite_mercado(text) from public;
revoke execute on function public.cm_endereco_livre(text) from public;
grant execute on function public.cm_convite_mercado(text) to anon, authenticated;
grant execute on function public.cm_endereco_livre(text) to anon, authenticated;

-- Atualização ao vivo (o Realtime respeita as políticas acima).
do $$ begin
  alter publication supabase_realtime add table public.cm_itens;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.cm_perfis;
exception when duplicate_object then null; end $$;

commit;

-- CONFERIR depois de rodar (deve listar só políticas com cm_meu_mercado(), além da do encarte):
--   select tablename, policyname, roles, qual, with_check from pg_policies
--   where schemaname = 'public' order by 1, 2;
