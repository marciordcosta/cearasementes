-- =====================================================================
-- Módulo Escalas (jornada 5x2): regras gerais + funcionários + exceções por dia.
--  - escala_parametros: linha única (id = 1) com as regras da empresa.
--  - escala_funcionarios: cadastro; cada um tem 2 dias de folga fixos na semana
--    (padrão sáb/dom) e, opcionalmente, horário próprio (senão usa o das regras).
--  - escala_excecoes: ajuste de UM dia específico de UM funcionário (folga extra,
--    troca de folga, horário diferente, etc.) — o resto da semana segue o padrão.
-- Dias da semana seguem o JS: 0 = domingo ... 6 = sábado.
-- =====================================================================

create table if not exists escala_parametros (
  id integer primary key default 1,
  horas_semanais numeric not null default 40,
  dias_trabalho_semana integer not null default 5,
  pausa_minutos integer not null default 60,
  horario_inicio text not null default '08:00',
  horario_fim text not null default '17:00',
  descanso_minimo_horas numeric not null default 11,
  folgas_consecutivas boolean not null default true,
  domingo_folga_minimo integer not null default 1,
  atualizado_em timestamptz not null default now(),
  constraint escala_parametros_singleton check (id = 1)
);
insert into escala_parametros (id) values (1) on conflict (id) do nothing;

create table if not exists escala_funcionarios (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cargo text not null default '',
  setor text not null default '',
  folgas integer[] not null default '{0,6}',
  horario_inicio text,
  horario_fim text,
  ativo boolean not null default true,
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists escala_excecoes (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  data date not null,
  tipo text not null check (tipo in ('folga', 'trabalho')),
  horario_inicio text,
  horario_fim text,
  observacao text not null default '',
  criado_em timestamptz not null default now(),
  unique (funcionario_id, data)
);

alter table escala_parametros enable row level security;
alter table escala_funcionarios enable row level security;
alter table escala_excecoes enable row level security;

drop policy if exists somente_autenticado_escala_parametros on escala_parametros;
create policy somente_autenticado_escala_parametros on escala_parametros for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
drop policy if exists somente_autenticado_escala_funcionarios on escala_funcionarios;
create policy somente_autenticado_escala_funcionarios on escala_funcionarios for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
drop policy if exists somente_autenticado_escala_excecoes on escala_excecoes;
create policy somente_autenticado_escala_excecoes on escala_excecoes for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
