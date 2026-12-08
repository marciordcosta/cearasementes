-- =====================================================================
-- Escalas: ZERAR os lançamentos (APAGA e não tem como desfazer).
-- Apaga: meses fechados, escalas geradas, folgas, ajustes e faltas, pedidos, histórico, horários lançados, observações,
--        intervalos, quitações, adiantamentos, férias e atestados.
-- Mantém: funcionários, setores, regras, feriados e salários.
-- Os arquivos de atestado já enviados ficam no Storage (bucket "atestados"): apagar pelo painel, se quiser.
-- =====================================================================
begin;
delete from escala_quitacoes;
delete from escala_adiantamentos;
delete from escala_solicitacoes;
delete from escala_historico;
delete from escala_ponto;
delete from escala_justificativas;
delete from escala_intervalos;
delete from escala_afastamentos;
delete from escala_excecoes;
delete from escala_folgas;
delete from escala_geracoes;
delete from escala_previas;
delete from escala_fechamentos;
commit;
