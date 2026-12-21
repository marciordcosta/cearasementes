-- =====================================================================
-- Catálogo de vendas: quais tabelas de preço cada usuário pode abrir
-- (catalogo = Padrão, revenda, vendedor).
--
-- Quem já tinha o Catálogo de vendas continua com as três.
-- Roda inteiro de uma vez; pode rodar de novo sem problema.
-- =====================================================================

alter table usuarios add column if not exists tabelas text[] not null default '{}';
update usuarios set tabelas = '{catalogo,revenda,vendedor}' where '/vendas' = any (modulos) and tabelas = '{}';
