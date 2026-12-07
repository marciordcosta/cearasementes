-- Escalas: horário do setor por bloco (seg a sex, sábado, domingo); null = o horário padrão.
-- Substitui horario_inicio/horario_fim do setor; quem já tinha horário próprio é convertido.
alter table escala_setores add column if not exists horarios jsonb;
update escala_setores s
set horarios = jsonb_build_object('semana', t.turno, 'sabado', t.turno, 'domingo', null)
from (
  select e.id, jsonb_build_object('inicio', e.horario_inicio, 'fim', e.horario_fim, 'pausaMinutos', coalesce((select p.pausa_minutos from escala_parametros p where p.id = 1), 60)) as turno
  from escala_setores e
  where e.horario_inicio is not null and e.horario_fim is not null
) t
where s.id = t.id and s.horarios is null;
