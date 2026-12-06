-- ClawMarket — tela "Mercados cadastrados" (só o admin master) e webhook de cadastro novo (06/12/2026)
-- =====================================================================================
-- O QUE FAZ
--   1. cm_admin_config: configurações do admin master (URL do webhook de cadastro, segredo
--      interno do disparo). Ninguém do app lê nem grava: só o servidor (service role).
--   2. cm_webhook_envios: registro de cada disparo do webhook (deu certo ou falhou). Também só
--      o servidor lê e grava. A tela do master mostra o último disparo de cada mercado.
--   3. Gatilho no cadastro: quando nasce uma linha em cm_mercados (mercado novo), o banco chama
--      /api/admin-mercados?acao=cadastro pelo pg_net, já no servidor. O servidor monta o payload
--      (sem senha, token, convite nem documento) e envia para a URL configurada. Se o pg_net
--      falhar ou não existir, o cadastro continua normal (o erro é engolido aqui).
--
-- COMO RODAR
--   Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
--   Depois de supabase/migracao-seguranca-multi-mercado.sql. É idempotente.
--   Se o app não estiver em https://claw-marketv2.vercel.app, troque a linha 'api_base' abaixo.
-- =====================================================================================

begin;

-- pg_net: chamadas HTTP saindo do banco, enviadas só depois do commit do cadastro.
create extension if not exists pg_net;

-- ---------- configurações do admin master ----------
create table if not exists public.cm_admin_config (
  chave text primary key,
  valor text,
  atualizado_em timestamptz not null default now()
);
-- endereço do app (para o gatilho chamar a função da Vercel)
insert into public.cm_admin_config (chave, valor) values ('api_base', 'https://claw-marketv2.vercel.app')
on conflict (chave) do nothing;
-- segredo interno: só o banco e o servidor conhecem; prova que o disparo veio do gatilho
insert into public.cm_admin_config (chave, valor) values ('segredo_disparo', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (chave) do nothing;

-- ---------- registro dos disparos ----------
create table if not exists public.cm_webhook_envios (
  id bigserial primary key,
  mercado_id text references public.cm_mercados (id) on delete cascade, -- null = evento de teste
  evento text not null,
  ok boolean not null,
  status_http integer,
  erro text,
  enviado_em timestamptz not null default now()
);
create index if not exists cm_webhook_envios_mercado on public.cm_webhook_envios (mercado_id, enviado_em desc);

-- RLS ligado e SEM política: anon e authenticated não leem nem gravam. Só o service role.
alter table public.cm_admin_config enable row level security;
alter table public.cm_webhook_envios enable row level security;
revoke all on public.cm_admin_config, public.cm_webhook_envios from anon, authenticated;
revoke all on sequence public.cm_webhook_envios_id_seq from anon, authenticated;
grant all on public.cm_admin_config, public.cm_webhook_envios to service_role;
grant usage, select on sequence public.cm_webhook_envios_id_seq to service_role;

-- ---------- gatilho: mercado novo -> servidor do ClawMarket ----------
create or replace function public.cm_avisar_cadastro() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text;
  segredo text;
begin
  select valor into base from public.cm_admin_config where chave = 'api_base';
  select valor into segredo from public.cm_admin_config where chave = 'segredo_disparo';
  if coalesce(base, '') = '' or coalesce(segredo, '') = '' then return new; end if;
  begin
    perform net.http_post(
      url := rtrim(base, '/') || '/api/admin-mercados?acao=cadastro',
      body := jsonb_build_object('mercado', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cm-disparo', segredo),
      timeout_milliseconds := 10000
    );
  exception when others then
    -- nunca trava o cadastro por causa do webhook
    null;
  end;
  return new;
end $$;
revoke execute on function public.cm_avisar_cadastro() from public, anon, authenticated;

drop trigger if exists cm_mercados_avisar_cadastro on public.cm_mercados;
create trigger cm_mercados_avisar_cadastro after insert on public.cm_mercados
  for each row execute function public.cm_avisar_cadastro();

commit;

-- CONFERIR depois de rodar:
--   select chave, case when chave = 'segredo_disparo' then '(oculto)' else valor end from public.cm_admin_config;
--   select tablename, policyname from pg_policies where tablename in ('cm_admin_config', 'cm_webhook_envios'); -- deve vir vazio
