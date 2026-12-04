-- Escalas: dia de descanso trabalhado, marcado como extra.
alter table escala_excecoes drop constraint if exists escala_excecoes_tipo_check;
alter table escala_excecoes add constraint escala_excecoes_tipo_check check (tipo in ('folga', 'trabalho', 'falta', 'extra'));
