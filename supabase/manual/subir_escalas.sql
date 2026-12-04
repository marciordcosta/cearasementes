-- ARQUIVO ÚNICO PRA PUBLICAR AS ESCALAS: cole tudo no SQL Editor do Supabase e clique em Run (uma vez).
-- Parte 1: atualiza o banco (0097 a 0105). Parte 2: ZERA os lançamentos das escalas.

-- >>>>>>>>>> 0097_escalas_somente_admin.sql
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


-- >>>>>>>>>> 0098_escalas_pedidos_historico.sql
-- =====================================================================
-- Escalas: pedidos (troca/folga) com aprovação, histórico de alterações e
-- limites legais nas regras. Rodar DEPOIS da 0097.
--
-- A partir daqui o operador não grava mais troca direto na escala: ele
-- cria um pedido e o administrador aprova. Em escala_excecoes (inclusive
-- falta) quem não é administrador só lê.
--
-- Se mudar o e-mail do administrador, ajustar aqui, na 0097 e em
-- src/features/auth/allowedEmails.ts.
-- =====================================================================

alter table escala_parametros add column if not exists max_horas_dia numeric not null default 8;
alter table escala_parametros add column if not exists max_dias_seguidos int not null default 6;

create table if not exists escala_solicitacoes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('troca', 'folga')),
  status text not null default 'pendente' check (status in ('pendente', 'aprovada', 'recusada', 'cancelada')),
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  colega_id uuid references escala_funcionarios(id) on delete cascade,
  data_a date not null,
  data_b date,
  compensatoria boolean not null default false,
  motivo text not null default '',
  resposta text not null default '',
  criado_por text not null default '',
  criado_em timestamptz not null default now(),
  resolvido_por text,
  resolvido_em timestamptz
);

create table if not exists escala_historico (
  id uuid primary key default gen_random_uuid(),
  quando timestamptz not null default now(),
  quem text not null,
  acao text not null
);

alter table escala_solicitacoes enable row level security;
alter table escala_historico enable row level security;

do $$
declare
  admin constant text := 'lower(auth.jwt() ->> ''email'') = ''marciordcosta@gmail.com''';
  logado constant text := 'auth.role() = ''authenticated''';
begin
  -- Pedidos: todos leem; qualquer logado cria PENDENTE ou desiste dele; só o administrador decide ou apaga.
  drop policy if exists leitura_solicitacoes on escala_solicitacoes;
  drop policy if exists criar_solicitacao on escala_solicitacoes;
  drop policy if exists admin_solicitacoes on escala_solicitacoes;
  execute format('create policy leitura_solicitacoes on escala_solicitacoes for select using (%s)', logado);
  execute format('create policy criar_solicitacao on escala_solicitacoes for insert with check (%s and status = ''pendente'')', logado);
  execute format('create policy admin_solicitacoes on escala_solicitacoes for all using (%s) with check (%s)', admin, admin);
  -- Qualquer logado pode desistir de um pedido ainda pendente (vira cancelado; nada é apagado).
  drop policy if exists excluir_solicitacao_pendente on escala_solicitacoes;
  execute format('create policy excluir_solicitacao_pendente on escala_solicitacoes for update using (%s and status = ''pendente'') with check (status = ''cancelada'')', logado);

  -- Histórico: todos leem e acrescentam (assinando com o próprio e-mail); ninguém altera nem apaga.
  drop policy if exists leitura_historico on escala_historico;
  drop policy if exists criar_historico on escala_historico;
  execute format('create policy leitura_historico on escala_historico for select using (%s)', logado);
  execute format('create policy criar_historico on escala_historico for insert with check (lower(quem) = lower(auth.jwt() ->> ''email''))');

  -- Ajustes de dia (inclusive falta): só o administrador grava.
  drop policy if exists somente_autenticado_escala_excecoes on escala_excecoes;
  drop policy if exists leitura_excecoes on escala_excecoes;
  drop policy if exists admin_excecoes on escala_excecoes;
  drop policy if exists operador_cria_falta on escala_excecoes;
  drop policy if exists operador_altera_falta on escala_excecoes;
  drop policy if exists operador_desfaz_falta on escala_excecoes;
  execute format('create policy leitura_excecoes on escala_excecoes for select using (%s)', logado);
  execute format('create policy admin_excecoes on escala_excecoes for all using (%s) with check (%s)', admin, admin);
end $$;


-- >>>>>>>>>> 0099_escalas_ponto.sql
-- =====================================================================
-- Escalas: controle de horas (ponto lançado pelo administrador),
-- justificativas, salários e folga compensatória por horas.
-- Rodar DEPOIS da 0098.
--
-- Salários ficam numa tabela própria, que só o administrador lê.
-- Se mudar o e-mail do administrador, ajustar aqui, na 0097, na 0098 e em
-- src/features/auth/allowedEmails.ts.
-- =====================================================================

alter table escala_funcionarios add column if not exists calcula_ponto boolean not null default true;
alter table escala_parametros add column if not exists tolerancia_minutos int not null default 10;
alter table escala_parametros add column if not exists divisor_horas numeric not null default 210;
alter table escala_parametros add column if not exists adicional_extra numeric not null default 50;
alter table escala_parametros add column if not exists adicional_domingo numeric not null default 100;
alter table escala_parametros add column if not exists mudancas_hora jsonb not null default '[]';
alter table escala_parametros add column if not exists max_folgas_semana int not null default 2;
alter table escala_solicitacoes add column if not exists horas numeric;

create table if not exists escala_ponto (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  data date not null,
  entrada text,
  saida text,
  pausa_minutos int not null default 0,
  saidas jsonb not null default '[]',
  abonado boolean not null default false,
  observacao text not null default '',
  unique (funcionario_id, data)
);

create table if not exists escala_justificativas (
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  data date not null,
  texto text not null default '',
  primary key (funcionario_id, data)
);

create table if not exists escala_salarios (
  funcionario_id uuid primary key references escala_funcionarios(id) on delete cascade,
  valor numeric not null check (valor >= 0)
);

alter table escala_ponto enable row level security;
alter table escala_justificativas enable row level security;
alter table escala_salarios enable row level security;

do $$
declare
  admin constant text := 'lower(auth.jwt() ->> ''email'') = ''marciordcosta@gmail.com''';
  logado constant text := 'auth.role() = ''authenticated''';
begin
  -- Ponto: todos leem as horas; só o administrador lança.
  drop policy if exists leitura_ponto on escala_ponto;
  drop policy if exists admin_ponto on escala_ponto;
  execute format('create policy leitura_ponto on escala_ponto for select using (%s)', logado);
  execute format('create policy admin_ponto on escala_ponto for all using (%s) with check (%s)', admin, admin);

  -- Justificativa: qualquer logado escreve e corrige; só o administrador apaga.
  drop policy if exists leitura_justificativas on escala_justificativas;
  drop policy if exists criar_justificativa on escala_justificativas;
  drop policy if exists alterar_justificativa on escala_justificativas;
  drop policy if exists admin_justificativas on escala_justificativas;
  execute format('create policy leitura_justificativas on escala_justificativas for select using (%s)', logado);
  execute format('create policy criar_justificativa on escala_justificativas for insert with check (%s)', logado);
  execute format('create policy alterar_justificativa on escala_justificativas for update using (%s) with check (%s)', logado, logado);
  execute format('create policy admin_justificativas on escala_justificativas for all using (%s) with check (%s)', admin, admin);

  -- Salários: ninguém além do administrador, nem pra ler.
  drop policy if exists admin_salarios on escala_salarios;
  execute format('create policy admin_salarios on escala_salarios for all using (%s) with check (%s)', admin, admin);
end $$;


-- >>>>>>>>>> 0100_escalas_intervalo.sql
-- =====================================================================
-- Escalas: cronômetro do intervalo (almoço). Só registro, não gera saldo.
-- Rodar DEPOIS da 0099.
--
-- Qualquer logado inicia e para o intervalo do PRÓPRIO DIA (data de Fortaleza);
-- mexer em outro dia, só o administrador.
-- Se mudar o e-mail do administrador, ajustar aqui, na 0097, 0098, 0099 e em
-- src/features/auth/allowedEmails.ts.
-- =====================================================================

alter table escala_parametros add column if not exists intervalo_minimo_minutos int not null default 30;
-- Celular pro botão do WhatsApp.
alter table escala_funcionarios add column if not exists telefone text not null default '';

create table if not exists escala_intervalos (
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  data date not null,
  periodos jsonb not null default '[]',
  primary key (funcionario_id, data)
);

alter table escala_intervalos enable row level security;

do $$
declare
  admin constant text := 'lower(auth.jwt() ->> ''email'') = ''marciordcosta@gmail.com''';
  usuario_hoje constant text := 'auth.role() = ''authenticated'' and data = (now() at time zone ''America/Fortaleza'')::date';
begin
  drop policy if exists leitura_intervalos on escala_intervalos;
  drop policy if exists criar_intervalo on escala_intervalos;
  drop policy if exists alterar_intervalo on escala_intervalos;
  drop policy if exists admin_intervalos on escala_intervalos;
  execute format('create policy leitura_intervalos on escala_intervalos for select using (auth.role() = ''authenticated'')');
  execute format('create policy criar_intervalo on escala_intervalos for insert with check (%s)', usuario_hoje);
  execute format('create policy alterar_intervalo on escala_intervalos for update using (%s) with check (%s)', usuario_hoje, usuario_hoje);
  execute format('create policy admin_intervalos on escala_intervalos for all using (%s) with check (%s)', admin, admin);
end $$;


-- >>>>>>>>>> 0101_escalas_dia_extra.sql
-- Escalas: dia de descanso trabalhado, marcado como extra.
alter table escala_excecoes drop constraint if exists escala_excecoes_tipo_check;
alter table escala_excecoes add constraint escala_excecoes_tipo_check check (tipo in ('folga', 'trabalho', 'falta', 'extra'));


-- >>>>>>>>>> 0102_escalas_tolerancia_dias.sql
-- Quantos dias por mês a tolerância de ponto cobre atraso ou saída antecipada (0 = sem limite).
alter table escala_parametros add column if not exists tolerancia_dias_mes integer not null default 0;


-- >>>>>>>>>> 0103_escalas_atestado_anexo.sql
-- Escalas: arquivo do atestado (foto ou PDF).
-- É dado de saúde: o bucket é PRIVADO (abre só por link temporário) e só o administrador acessa.
-- Se mudar o e-mail do administrador, ajustar aqui também.
alter table escala_afastamentos add column if not exists anexo_nome text not null default '';
alter table escala_afastamentos add column if not exists anexo_caminho text not null default '';

insert into storage.buckets (id, name, public, file_size_limit)
values ('atestados', 'atestados', false, 10485760)
on conflict (id) do nothing;

drop policy if exists admin_storage_atestados on storage.objects;
create policy admin_storage_atestados on storage.objects for all
  using (bucket_id = 'atestados' and lower(auth.jwt() ->> 'email') = 'marciordcosta@gmail.com')
  with check (bucket_id = 'atestados' and lower(auth.jwt() ->> 'email') = 'marciordcosta@gmail.com');


-- >>>>>>>>>> 0104_escalas_quitacoes.sql
-- Escalas: quitação (total ou parcial) do saldo de horas e faltas. O que não é quitado passa pro mês seguinte.
-- Tem valores em dinheiro: só o administrador acessa. Se mudar o e-mail dele, ajustar aqui também.
create table if not exists escala_quitacoes (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  -- yyyy-mm do fechamento em que foi quitado
  mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  -- positivo: pago ao funcionário; negativo: descontado dele
  valor numeric not null,
  -- o que a quitação consumiu do saldo
  horas_extra numeric not null default 0,
  horas_cheio numeric not null default 0,
  horas_debito numeric not null default 0,
  diarias numeric not null default 0,
  quem text not null default '',
  quando timestamptz not null default now()
);

alter table escala_quitacoes enable row level security;
drop policy if exists admin_quitacoes on escala_quitacoes;
create policy admin_quitacoes on escala_quitacoes for all
  using (lower(auth.jwt() ->> 'email') = 'marciordcosta@gmail.com')
  with check (lower(auth.jwt() ->> 'email') = 'marciordcosta@gmail.com');


-- >>>>>>>>>> 0105_escalas_adiantamentos.sql
-- Escalas: adiantamento em dinheiro, descontado de uma vez ou em parcelas. Rodar depois da 0104.
-- Só o administrador acessa. Se mudar o e-mail dele, ajustar aqui também.
create table if not exists escala_adiantamentos (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  data date not null,
  valor numeric not null check (valor > 0),
  parcelas integer not null default 1 check (parcelas between 1 and 48),
  periodo text not null default 'mensal' check (periodo in ('mensal', 'quinzenal')),
  -- data do primeiro desconto
  primeira date not null,
  observacao text not null default '',
  quem text not null default '',
  quando timestamptz not null default now()
);

alter table escala_adiantamentos enable row level security;
drop policy if exists admin_adiantamentos on escala_adiantamentos;
create policy admin_adiantamentos on escala_adiantamentos for all
  using (lower(auth.jwt() ->> 'email') = 'marciordcosta@gmail.com')
  with check (lower(auth.jwt() ->> 'email') = 'marciordcosta@gmail.com');

-- quanto de adiantamento cada quitação consumiu
alter table escala_quitacoes add column if not exists reais numeric not null default 0;


-- >>>>>>>>>> Parte 2: zerar
-- =====================================================================
-- Escalas: ZERAR os lançamentos (APAGA e não tem como desfazer).
-- Apaga: escalas geradas, folgas, ajustes e faltas, pedidos, histórico, horários lançados, observações,
--        intervalos, quitações, adiantamentos, férias e atestados.
-- Mantém: funcionários, setores, regras, feriados e salários.
-- Os arquivos de atestado já enviados ficam no Storage (bucket "atestados"): apagar pelo painel, se quiser.
-- =====================================================================
begin;
delete from escala_quitacoes;
delete from escala_adiantamentos;
delete from escala_solicitacoes;
delete from escala_historico;
delete from escala_ponto;
delete from escala_justificativas;
delete from escala_intervalos;
delete from escala_afastamentos;
delete from escala_excecoes;
delete from escala_folgas;
delete from escala_geracoes;
commit;
