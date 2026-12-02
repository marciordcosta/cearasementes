-- =====================================================================
-- Escalas, etapa 2: escala gerada automaticamente por mês.
--  - escala_folgas: cada linha = um dia de folga gerado pro funcionário
--    (quem tem "folga travada" não usa isso — segue os dias fixos do cadastro).
--  - escala_geracoes: quais meses já foram gerados (o mês de uma semana é o
--    da QUINTA-feira dela, então todo dia pertence a exatamente um mês).
--    É também o histórico: meses gerados ficam guardados e podem ser revistos.
--  - escala_parametros.horarios_dia: horário diferente em certos dias da
--    semana (ex.: sábado mais curto). Chave = dia da semana (0 dom ... 6 sáb).
-- =====================================================================

alter table escala_parametros add column if not exists horarios_dia jsonb not null default '{}'::jsonb;

-- Falta: dia de trabalho em que a pessoa não compareceu (registrada na tela da escala).
alter table escala_excecoes drop constraint if exists escala_excecoes_tipo_check;
alter table escala_excecoes add constraint escala_excecoes_tipo_check check (tipo in ('folga', 'trabalho', 'falta'));

create table if not exists escala_folgas (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  data date not null,
  unique (funcionario_id, data)
);
create index if not exists escala_folgas_data_idx on escala_folgas (data);

create table if not exists escala_geracoes (
  ano integer not null,
  mes integer not null check (mes between 1 and 12),
  gerado_em timestamptz not null default now(),
  primary key (ano, mes)
);

alter table escala_folgas enable row level security;
alter table escala_geracoes enable row level security;

drop policy if exists somente_autenticado_escala_folgas on escala_folgas;
create policy somente_autenticado_escala_folgas on escala_folgas for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
drop policy if exists somente_autenticado_escala_geracoes on escala_geracoes;
create policy somente_autenticado_escala_geracoes on escala_geracoes for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
