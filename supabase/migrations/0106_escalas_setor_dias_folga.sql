-- Escalas: o setor define os dias de folga do sorteio (0 = domingo; vazio = qualquer dia aberto), o horário
-- (null = o das Regras) e se calcula banco de horas. Substitui o horário e o cálculo que ficavam no funcionário.
alter table escala_setores add column if not exists dias_folga int[] not null default '{}';
alter table escala_setores add column if not exists horario_inicio text;
alter table escala_setores add column if not exists horario_fim text;
alter table escala_setores add column if not exists calcula_ponto boolean not null default true;
-- Horário próprio de um feriado trabalhado.
alter table escala_feriados add column if not exists horario_inicio text;
alter table escala_feriados add column if not exists horario_fim text;
alter table escala_feriados add column if not exists pausa_minutos int;
-- Folga coletiva marcada na agenda de feriados.
alter table escala_feriados add column if not exists coletiva boolean not null default false;
