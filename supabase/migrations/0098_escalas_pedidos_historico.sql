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
