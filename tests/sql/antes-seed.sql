-- Mercados criados ANTES da migração (pelo gatilho antigo), para testar o backfill.
insert into auth.users (email, raw_user_meta_data) values
  ('a@t', '{"usuario":"a","mercado_nome":"Mercado Teste Bom Preço"}'),
  ('b@t', '{"usuario":"b","mercado_nome":"JV Supermercado"}'),
  ('c@t', '{"usuario":"c","mercado_nome":"Demo"}'),     -- vira "demo": reservado DEPOIS da migração
  ('d@t', '{"usuario":"d","mercado_nome":"Loja"}');     -- idem "loja"
