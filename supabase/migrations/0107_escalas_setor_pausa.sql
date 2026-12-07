-- Escalas: intervalo do horário próprio do setor (null = o das Regras).
alter table escala_setores add column if not exists pausa_minutos int;
