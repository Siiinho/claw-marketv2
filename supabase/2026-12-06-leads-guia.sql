-- 06/12/2026: leads da página de captura /guia-jornal/ (funil "Comenta JORNAL").
-- Rodar UMA vez no SQL Editor do Supabase de produção (é idempotente: pode rodar de novo).
-- NÃO foi aplicado em produção: o dono roda quando aprovar o funil.
--
-- Quem grava: só a função da Vercel /api/leads, com a SUPABASE_SERVICE_ROLE_KEY (no servidor).
-- O navegador (anon) e os logins dos mercados (authenticated) não leem nem gravam nada aqui:
-- RLS ligada e nenhuma política, mais os grants retirados.

create table if not exists public.cm_leads (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  nome          text not null,
  mercado       text,
  whatsapp      text,
  origem        text,                     -- ex.: instagram (vem do ?origem= do link da DM)
  aceite_lgpd   boolean not null,
  aceite_texto  text not null,            -- o texto exato que a pessoa aceitou (prova do consentimento)
  aceite_em     timestamptz not null default now(),
  ip_hash       text,                     -- sha256 do IP com sal: só para limitar abuso, sem guardar o IP
  brevo_status  text not null default 'pendente', -- pendente (sem chave) | enviado | erro
  brevo_erro    text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint cm_leads_aceite check (aceite_lgpd = true),
  constraint cm_leads_email_unico unique (email),
  constraint cm_leads_email_formato check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  constraint cm_leads_nome_tam check (length(nome) between 1 and 80),
  constraint cm_leads_mercado_tam check (mercado is null or length(mercado) <= 100),
  constraint cm_leads_whats_formato check (whatsapp is null or whatsapp ~ '^[0-9]{10,13}$')
);

-- um lead por e-mail (gravado sempre em minúsculas): quem pedir de novo só atualiza os dados
create index if not exists cm_leads_ip_recentes on public.cm_leads (ip_hash, atualizado_em);

alter table public.cm_leads enable row level security;
revoke all on table public.cm_leads from anon, authenticated;
grant all on table public.cm_leads to service_role;

-- Para ver os leads: SQL Editor →  select nome, mercado, email, whatsapp, origem, criado_em from cm_leads order by criado_em desc;
-- Para apagar um lead que pediu (LGPD): delete from cm_leads where email = lower('pessoa@exemplo.com');
