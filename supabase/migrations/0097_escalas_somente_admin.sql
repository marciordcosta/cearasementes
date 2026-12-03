-- =====================================================================
-- Escalas: configuração e geração só pelo administrador, garantido no banco
-- (esconder o botão na tela não impede uma chamada direta à API).
--
-- Todo usuário autenticado continua LENDO tudo. Gravar em regras,
-- funcionários, setores, feriados, afastamentos e escala gerada: só o
-- administrador. A tabela escala_excecoes fica liberada pra qualquer
-- autenticado, porque é nela que os operadores gravam troca de folga e falta.
--
-- Se mudar o e-mail do administrador, ajustar aqui e em
-- src/features/auth/allowedEmails.ts.
-- =====================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'escala_parametros', 'escala_funcionarios', 'escala_setores', 'escala_feriados',
    'escala_afastamentos', 'escala_folgas', 'escala_geracoes'
  ]
  loop
    execute format('drop policy if exists %I on %I;', 'somente_autenticado_' || t, t);
    execute format('drop policy if exists %I on %I;', 'leitura_autenticado_' || t, t);
    execute format('drop policy if exists %I on %I;', 'escrita_admin_' || t, t);
    execute format('create policy %I on %I for select using (auth.role() = ''authenticated'');', 'leitura_autenticado_' || t, t);
    execute format(
      'create policy %I on %I for all using (lower(auth.jwt() ->> ''email'') = ''marciordcosta@gmail.com'') with check (lower(auth.jwt() ->> ''email'') = ''marciordcosta@gmail.com'');',
      'escrita_admin_' || t,
      t
    );
  end loop;
end $$;
