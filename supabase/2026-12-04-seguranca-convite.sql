-- 04/12/2026: segurança do código de convite da equipe (cm_convite_mercado).
-- Rodar UMA vez no SQL Editor do Supabase de produção (pode rodar de novo: é idempotente).
-- Não apaga nem troca nenhum código existente.
--
-- 1) cm_convite_mercado só responde para quem está logado (sai o grant para anon) e conta
--    tentativas erradas: 10 erros em 15 minutos bloqueiam aquele login por 15 minutos.
-- 2) Códigos NOVOS têm 12 letras minúsculas e números (36^12 combinações), gerados com
--    gen_random_uuid() (aleatório criptográfico). Antes: 6 caracteres hexadecimais de md5(random()).
--    Os códigos antigos de 6 caracteres continuam valendo até serem trocados.
--
-- O cadastro "Sou da equipe" (signUp com convite) não passa por esta função: o gatilho
-- cm_novo_usuario confere o código e recusa a conta se ele não existir. Ali a proteção contra
-- tentativas é o rate limit do Supabase Auth (cadastros por IP).

-- ---------- 2) gerador de códigos fortes ----------
create or replace function public.cm_gerar_convite()
returns text language plpgsql volatile set search_path = public, pg_catalog as $$
declare
  alfabeto constant text := 'abcdefghijklmnopqrstuvwxyz0123456789';
  tamanho constant int := 12;
  codigo text := '';
  bytes bytea;
  b int;
begin
  while length(codigo) < tamanho loop
    bytes := uuid_send(gen_random_uuid());
    -- os 6 primeiros bytes de um UUID v4 são totalmente aleatórios; 252 = 7 * 36 evita viés
    for i in 0..5 loop
      b := get_byte(bytes, i);
      if b < 252 and length(codigo) < tamanho then
        codigo := codigo || substr(alfabeto, (b % 36) + 1, 1);
      end if;
    end loop;
  end loop;
  return codigo;
end $$;
revoke all on function public.cm_gerar_convite() from public;
revoke execute on function public.cm_gerar_convite() from anon;
grant execute on function public.cm_gerar_convite() to authenticated, service_role;

alter table public.cm_mercados alter column convite set default public.cm_gerar_convite();

-- ---------- 1) tentativas erradas por login ----------
create table if not exists public.cm_convite_tentativas (
  usuario uuid not null,
  em timestamptz not null default now()
);
create index if not exists cm_convite_tentativas_usuario_em on public.cm_convite_tentativas (usuario, em);
alter table public.cm_convite_tentativas enable row level security;
-- sem políticas: só a função abaixo (security definer) lê e grava
revoke all on table public.cm_convite_tentativas from anon, authenticated;

create or replace function public.cm_convite_mercado(p_convite text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_usuario uuid := auth.uid();
  v_nome text;
begin
  if v_usuario is null then
    return null;
  end if;
  if (select count(*) from public.cm_convite_tentativas
      where usuario = v_usuario and em > now() - interval '15 minutes') >= 10 then
    raise exception 'muitas tentativas de código; tente de novo em alguns minutos' using errcode = 'P0001';
  end if;
  select nome into v_nome from public.cm_mercados where convite = lower(trim(p_convite));
  if v_nome is null then
    insert into public.cm_convite_tentativas (usuario) values (v_usuario);
    delete from public.cm_convite_tentativas where em < now() - interval '1 day';
  end if;
  return v_nome;
end $$;
revoke all on function public.cm_convite_mercado(text) from public;
revoke execute on function public.cm_convite_mercado(text) from anon;
grant execute on function public.cm_convite_mercado(text) to authenticated, service_role;

-- ---------- conferência (só leitura) ----------
-- select proacl from pg_proc where proname = 'cm_convite_mercado';   -- não deve ter anon=X
-- select column_default from information_schema.columns
--   where table_schema = 'public' and table_name = 'cm_mercados' and column_name = 'convite';
-- select length(convite), count(*) from public.cm_mercados group by 1;

-- ---------- opcional, decisão do dono: trocar os códigos antigos de 6 caracteres ----------
-- Quem usa o código antigo precisará do novo (o dono vê em "Usuários"). Não roda sozinho:
-- update public.cm_mercados set convite = public.cm_gerar_convite() where length(convite) < 10;
