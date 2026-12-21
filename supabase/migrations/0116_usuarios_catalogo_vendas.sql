-- =====================================================================
-- Catálogo de vendas (loja): entra com o usuário e a senha do sistema.
--   codigo_vendedor  código do funcionário no ERP360, vai no pedido
--   sessao_desde     senha trocada: os aparelhos que já tinham entrado pedem a senha de novo
--
-- Roda inteiro de uma vez; pode rodar de novo sem problema.
-- =====================================================================

alter table usuarios add column if not exists codigo_vendedor integer;
alter table usuarios add column if not exists sessao_desde timestamptz;
