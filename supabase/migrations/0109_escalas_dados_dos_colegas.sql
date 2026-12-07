-- =====================================================================
-- Escalas: o usuário continua vendo a escala da equipe, mas não recebe mais
-- o telefone nem a observação/anexo do afastamento dos colegas.
-- Das tabelas ele só lê o que é dele; o da equipe vem pelas funções abaixo.
--
-- Roda inteiro de uma vez; pode rodar de novo sem problema.
-- =====================================================================

drop policy if exists equipe_le on escala_funcionarios;
drop policy if exists equipe_le on escala_afastamentos;
drop policy if exists meu_le on escala_funcionarios;
drop policy if exists meu_le on escala_afastamentos;
create policy meu_le on escala_funcionarios for select using (id = meu_funcionario());
create policy meu_le on escala_afastamentos for select using (funcionario_id = meu_funcionario());

create or replace function equipe_funcionarios() returns setof escala_funcionarios
language plpgsql stable security definer set search_path = public as $$
declare
  r escala_funcionarios;
  eu uuid := meu_funcionario();
begin
  if not eh_admin() and eu is null then return; end if;
  for r in select * from escala_funcionarios loop
    if not eh_admin() and r.id <> eu then r.telefone := ''; end if;
    return next r;
  end loop;
end $$;

create or replace function equipe_afastamentos() returns setof escala_afastamentos
language plpgsql stable security definer set search_path = public as $$
declare
  r escala_afastamentos;
  eu uuid := meu_funcionario();
begin
  if not eh_admin() and eu is null then return; end if;
  for r in select * from escala_afastamentos loop
    if not eh_admin() and r.funcionario_id <> eu then
      r.observacao := '';
      r.anexo_nome := '';
      r.anexo_caminho := '';
    end if;
    return next r;
  end loop;
end $$;

revoke all on function equipe_funcionarios() from public, anon;
revoke all on function equipe_afastamentos() from public, anon;
grant execute on function equipe_funcionarios() to authenticated;
grant execute on function equipe_afastamentos() to authenticated;
