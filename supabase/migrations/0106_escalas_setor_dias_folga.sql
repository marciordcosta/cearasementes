-- Escalas: dias da semana (0 = domingo) em que o sorteio pode dar folga a cada setor. Vazio = qualquer dia aberto.
alter table escala_setores add column if not exists dias_folga int[] not null default '{}';
