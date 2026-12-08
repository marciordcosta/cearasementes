-- Banco de horas: ligado = o que passa em cada semana; desligado = só o que a média semanal do mês passar.
alter table escala_parametros add column if not exists banco_semanal boolean not null default true;
