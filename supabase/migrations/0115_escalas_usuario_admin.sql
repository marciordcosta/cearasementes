-- =====================================================================
-- Usuário "administrador das Escalas": opera tudo (horários, faltas, folgas,
-- geração, horas, pagamentos), mas não altera as configurações (regras,
-- setores, funcionários, salários) nem os usuários.
--
-- Roda inteiro de uma vez; pode rodar de novo sem problema.
-- =====================================================================

alter table usuarios add column if not exists admin boolean not null default false;

-- O administrador principal ou um usuário marcado como administrador.
create or replace function eh_gestor() returns boolean language sql stable security definer set search_path = public as $$
  select eh_admin() or exists (select 1 from usuarios where id = auth.uid() and admin and not bloqueado and '/escalas' = any (modulos))
$$;

do $$
declare
  t text;
begin
  -- Operação: lê e grava. Os feriados entram porque a geração da escala grava a decisão de cada um.
  foreach t in array array['escala_excecoes', 'escala_folgas', 'escala_geracoes', 'escala_solicitacoes', 'escala_historico',
                           'escala_ponto', 'escala_justificativas', 'escala_intervalos', 'escala_afastamentos',
                           'escala_adiantamentos', 'escala_quitacoes', 'escala_fechamentos', 'escala_previas', 'escala_feriados'] loop
    execute format('drop policy if exists gestor_tudo on %I', t);
    execute format('create policy gestor_tudo on %I for all using (eh_gestor()) with check (eh_gestor())', t);
  end loop;
  -- Configurações: só leitura.
  foreach t in array array['escala_funcionarios', 'escala_setores', 'escala_parametros', 'escala_salarios'] loop
    execute format('drop policy if exists gestor_le on %I', t);
    execute format('create policy gestor_le on %I for select using (eh_gestor())', t);
  end loop;
end $$;

drop policy if exists gestor_atestados on storage.objects;
create policy gestor_atestados on storage.objects for all
  using (bucket_id = 'atestados' and eh_gestor())
  with check (bucket_id = 'atestados' and eh_gestor());

create or replace function equipe_funcionarios() returns setof escala_funcionarios
language plpgsql stable security definer set search_path = public as $$
declare
  r escala_funcionarios;
  eu uuid := meu_funcionario();
  gestor boolean := eh_gestor();
begin
  if not gestor and eu is null then return; end if;
  for r in select * from escala_funcionarios loop
    if not gestor and r.id <> eu then
      r.telefone := '';
      r.nivel := 'padrao';
    end if;
    return next r;
  end loop;
end $$;

create or replace function equipe_afastamentos() returns setof escala_afastamentos
language plpgsql stable security definer set search_path = public as $$
declare
  r escala_afastamentos;
  eu uuid := meu_funcionario();
  gestor boolean := eh_gestor();
begin
  if not gestor and eu is null then return; end if;
  for r in select * from escala_afastamentos loop
    if not gestor and r.funcionario_id <> eu then
      r.observacao := '';
      r.anexo_nome := '';
      r.anexo_caminho := '';
    end if;
    return next r;
  end loop;
end $$;
