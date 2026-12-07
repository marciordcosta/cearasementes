-- =====================================================================
-- Salário com histórico: cada valor vale a partir de um mês, para um
-- aumento não recalcular os meses anteriores.
-- Os salários já cadastrados ficam valendo desde sempre.
--
-- Roda inteiro de uma vez; pode rodar de novo sem problema.
-- =====================================================================

alter table escala_salarios add column if not exists desde text not null default '2000-01';
alter table escala_salarios drop constraint if exists escala_salarios_pkey;
alter table escala_salarios add constraint escala_salarios_pkey primary key (funcionario_id, desde);
