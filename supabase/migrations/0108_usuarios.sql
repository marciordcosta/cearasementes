-- =====================================================================
-- Usuários com login e senha, e acesso por módulo.
--
-- Até aqui, qualquer pessoa autenticada lia (e em muitos casos gravava) tudo.
-- Agora: o administrador continua com acesso total; cada usuário só alcança as
-- tabelas dos módulos marcados no cadastro dele; nas Escalas ele vê só o que é
-- dele (ponto, banco, adiantamentos, observações) e a escala da equipe.
-- A leitura pública do Catálogo Online não muda.
--
-- Roda inteiro de uma vez; pode rodar de novo sem problema.
-- =====================================================================

create table if not exists usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  usuario text not null unique,
  funcionario_id uuid unique references escala_funcionarios(id) on delete set null,
  modulos text[] not null default '{}',
  bloqueado boolean not null default false,
  criado_em timestamptz not null default now()
);

create or replace function eh_admin() returns boolean language sql stable as $$
  select coalesce(lower(auth.jwt() ->> 'email') = 'marciordcosta@gmail.com', false)
$$;

-- O usuário logado (não bloqueado) tem algum desses módulos?
create or replace function tem_modulo(m text[]) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where id = auth.uid() and not bloqueado and modulos && m)
$$;

-- Funcionário ligado ao usuário logado que tem as Escalas; nulo pra qualquer outro.
create or replace function meu_funcionario() returns uuid language sql stable security definer set search_path = public as $$
  select funcionario_id from usuarios where id = auth.uid() and not bloqueado and '/escalas' = any (modulos)
$$;

-- Limpa as políticas de todas as tabelas (menos as de leitura pública) e deixa só o administrador.
do $$
declare
  t text;
  pol text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t and policyname not like 'leitura_publica%' loop
      execute format('drop policy %I on %I', pol, t);
    end loop;
    execute format('create policy admin_tudo on %I for all using (eh_admin()) with check (eh_admin())', t);
  end loop;
end $$;

-- Cada um lê o próprio cadastro.
create policy meu_cadastro on usuarios for select using (id = auth.uid());

-- Demais módulos: quem lê e quem grava em cada tabela.
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('produtos', '{/precificacao,/fretes,/arquivos,/,/uploads}', '{/precificacao,/uploads}'),
      ('produto_precos', '{/precificacao,/fretes,/arquivos,/,/uploads}', '{/precificacao,/uploads}'),
      ('categorias', '{/precificacao,/fretes,/arquivos,/,/uploads}', '{/precificacao,/uploads}'),
      ('subcategorias', '{/precificacao,/fretes,/arquivos,/,/uploads}', '{/precificacao,/uploads}'),
      ('categoria_margens', '{/precificacao,/fretes,/arquivos,/,/uploads}', '{/precificacao,/uploads}'),
      ('subcategoria_margens', '{/precificacao,/fretes,/arquivos,/,/uploads}', '{/precificacao,/uploads}'),
      ('custos_personalizados', '{/precificacao,/fretes,/arquivos,/,/uploads}', '{/precificacao,/uploads}'),
      ('fornecedores', '{/precificacao,/fretes,/arquivos,/,/uploads}', '{/precificacao,/uploads}'),
      ('canais_preco', '{/precificacao,/fretes,/arquivos,/,/uploads}', '{/precificacao,/uploads,/fretes}'),
      ('catalogo_publico_itens', '{/precificacao}', '{/precificacao}'),
      ('catalogo_publico_canais', '{/precificacao}', '{/precificacao}'),
      ('arquivos_laudos', '{/arquivos,/precificacao}', '{/arquivos}'),
      ('arquivos_parametrizacao_produtos', '{/arquivos,/precificacao}', '{/arquivos}'),
      ('arquivos_fatores_plantio', '{/arquivos,/precificacao}', '{/arquivos}'),
      ('arquivos_manual_plantio', '{/arquivos,/precificacao}', '{/arquivos}'),
      ('arquivos_checklist_perguntas', '{/arquivos,/precificacao}', '{/arquivos}'),
      ('arquivos_checklist_opcoes', '{/arquivos,/precificacao}', '{/arquivos}'),
      ('transportadoras', '{/fretes,/precificacao}', '{/fretes}'),
      ('transportadora_prazos', '{/fretes,/precificacao}', '{/fretes}'),
      ('rota_parametros', '{/fretes,/precificacao}', '{/fretes}'),
      ('rota_cidades_cache', '{/fretes,/precificacao}', '{/fretes,/precificacao}'),
      ('entregas_transportadora', '{/,/precificacao,/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('vendas_tabela_preco', '{/,/precificacao,/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('vendas_tabela_preco_itens', '{/,/precificacao,/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('vendas_tabela_preco_pagamentos', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('upload_mapeamentos', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('uploads_log', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('conciliacao_arquivos', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('conciliacao_grupos', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('conciliacao_lancamentos_banco', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('conciliacao_lancamentos_sistema', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('conciliacao_regras', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('conciliacao_rotulos_categoria', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}'),
      ('conciliacao_sugestoes_descartadas', '{/uploads,/conciliacao}', '{/uploads,/conciliacao}')
    ) as m(tabela, le, grava)
  loop
    if to_regclass('public.' || r.tabela) is null then continue; end if;
    execute format('create policy modulo_le on %I for select using (tem_modulo(%L::text[]))', r.tabela, r.le);
    execute format('create policy modulo_insere on %I for insert with check (tem_modulo(%L::text[]))', r.tabela, r.grava);
    execute format('create policy modulo_altera on %I for update using (tem_modulo(%L::text[])) with check (tem_modulo(%L::text[]))', r.tabela, r.grava, r.grava);
    execute format('create policy modulo_apaga on %I for delete using (tem_modulo(%L::text[]))', r.tabela, r.grava);
  end loop;
end $$;

-- Escalas: o que a equipe toda vê (a própria escala depende da dos colegas).
do $$
declare
  t text;
begin
  foreach t in array array['escala_parametros', 'escala_setores', 'escala_feriados', 'escala_folgas', 'escala_geracoes',
                           'escala_funcionarios', 'escala_excecoes', 'escala_afastamentos', 'escala_solicitacoes'] loop
    execute format('create policy equipe_le on %I for select using (meu_funcionario() is not null)', t);
  end loop;
  -- Só o que é da pessoa.
  foreach t in array array['escala_ponto', 'escala_quitacoes', 'escala_adiantamentos', 'escala_intervalos', 'escala_justificativas'] loop
    execute format('create policy meu_le on %I for select using (funcionario_id = meu_funcionario())', t);
  end loop;
end $$;

create policy minha_observacao_insere on escala_justificativas for insert with check (funcionario_id = meu_funcionario());
create policy minha_observacao_altera on escala_justificativas for update
  using (funcionario_id = meu_funcionario()) with check (funcionario_id = meu_funcionario());

create policy meu_intervalo_insere on escala_intervalos for insert
  with check (funcionario_id = meu_funcionario() and data = (now() at time zone 'America/Fortaleza')::date);
create policy meu_intervalo_altera on escala_intervalos for update
  using (funcionario_id = meu_funcionario() and data = (now() at time zone 'America/Fortaleza')::date)
  with check (funcionario_id = meu_funcionario() and data = (now() at time zone 'America/Fortaleza')::date);

create policy meu_pedido on escala_solicitacoes for insert
  with check (status = 'pendente' and funcionario_id = meu_funcionario());
-- Excluir o próprio pedido ou recusar a troca que fizeram com ele.
create policy meu_pedido_encerra on escala_solicitacoes for update
  using (status = 'pendente' and (funcionario_id = meu_funcionario() or colega_id = meu_funcionario()))
  with check (status in ('cancelada', 'recusada'));

create policy meu_historico on escala_historico for insert
  with check (meu_funcionario() is not null and lower(quem) = lower(auth.jwt() ->> 'email'));

-- O colega aceita a troca: só ele, só pedido pendente, e a escala muda junto.
create or replace function aceitar_troca(pedido uuid) returns void language plpgsql security definer set search_path = public as $$
declare
  s escala_solicitacoes;
  eu uuid := meu_funcionario();
  nome_a text;
  nome_b text;
  hoje date := (now() at time zone 'America/Fortaleza')::date;
begin
  select * into s from escala_solicitacoes where id = pedido for update;
  if eu is null or s.id is null or s.tipo <> 'troca' or s.status <> 'pendente' or s.colega_id is distinct from eu then
    raise exception 'O pedido não pode ser aprovado.';
  end if;
  if s.data_b is null or s.data_a < hoje or s.data_b < hoje then
    raise exception 'A troca é de um dia que já passou.';
  end if;
  select nome into nome_a from escala_funcionarios where id = s.funcionario_id;
  select nome into nome_b from escala_funcionarios where id = s.colega_id;
  insert into escala_excecoes (funcionario_id, data, tipo, horario_inicio, horario_fim, observacao) values
    (s.funcionario_id, s.data_a, 'trabalho', null, null, 'Troca de folga com ' || nome_b),
    (s.colega_id, s.data_a, 'folga', null, null, 'Troca de folga com ' || nome_a),
    (s.colega_id, s.data_b, 'trabalho', null, null, 'Troca de folga com ' || nome_a),
    (s.funcionario_id, s.data_b, 'folga', null, null, 'Troca de folga com ' || nome_b)
  on conflict (funcionario_id, data) do update
    set tipo = excluded.tipo, horario_inicio = null, horario_fim = null, observacao = excluded.observacao;
  update escala_solicitacoes set status = 'aprovada', resolvido_por = auth.jwt() ->> 'email', resolvido_em = now() where id = pedido;
end $$;
revoke all on function aceitar_troca(uuid) from public, anon;
grant execute on function aceitar_troca(uuid) to authenticated;

-- Arquivos de laudo: gravar só o administrador ou quem tem o módulo Arquivos.
drop policy if exists autenticado_storage_laudos_insert on storage.objects;
drop policy if exists autenticado_storage_laudos_update on storage.objects;
drop policy if exists autenticado_storage_laudos_delete on storage.objects;
drop policy if exists laudos_insere on storage.objects;
drop policy if exists laudos_altera on storage.objects;
drop policy if exists laudos_apaga on storage.objects;
create policy laudos_insere on storage.objects for insert with check (bucket_id = 'laudos' and (eh_admin() or tem_modulo('{/arquivos}')));
create policy laudos_altera on storage.objects for update using (bucket_id = 'laudos' and (eh_admin() or tem_modulo('{/arquivos}')));
create policy laudos_apaga on storage.objects for delete using (bucket_id = 'laudos' and (eh_admin() or tem_modulo('{/arquivos}')));
