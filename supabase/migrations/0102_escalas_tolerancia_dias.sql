-- Quantos dias por mês a tolerância de ponto cobre atraso ou saída antecipada (0 = sem limite).
alter table escala_parametros add column if not exists tolerancia_dias_mes integer not null default 0;
