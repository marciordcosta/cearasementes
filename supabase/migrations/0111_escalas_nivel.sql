-- =====================================================================
-- Nível do funcionário (sênior, padrão, júnior), usado para avisar os dias
-- sem nenhum sênior. O usuário não recebe o nível dos colegas.
--
-- Roda inteiro de uma vez; pode rodar de novo sem problema.
-- =====================================================================

alter table escala_funcionarios add column if not exists nivel text not null default 'padrao';
alter table escala_funcionarios drop constraint if exists escala_funcionarios_nivel_check;
alter table escala_funcionarios add constraint escala_funcionarios_nivel_check check (nivel in ('senior', 'padrao', 'junior'));

create or replace function equipe_funcionarios() returns setof escala_funcionarios
language plpgsql stable security definer set search_path = public as $$
declare
  r escala_funcionarios;
  eu uuid := meu_funcionario();
begin
  if not eh_admin() and eu is null then return; end if;
  for r in select * from escala_funcionarios loop
    if not eh_admin() and r.id <> eu then
      r.telefone := '';
      r.nivel := 'padrao';
    end if;
    return next r;
  end loop;
end $$;
