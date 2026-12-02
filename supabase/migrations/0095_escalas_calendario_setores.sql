-- =====================================================================
-- Escalas, etapa 1: setores (com mínimo/máximo de pessoas), calendário
-- (dias da semana sem expediente / sem folga, feriados) e afastamentos
-- (férias, atestados). Funcionário passa a apontar pra um setor cadastrado
-- (antes era texto livre) e ganha o campo "folga travada".
-- =====================================================================

create table if not exists escala_setores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  minimo integer not null default 0,
  maximo integer,
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);

alter table escala_parametros add column if not exists dias_sem_expediente integer[] not null default '{0}';
alter table escala_parametros add column if not exists dias_sem_folga integer[] not null default '{}';

alter table escala_funcionarios add column if not exists setor_id uuid references escala_setores(id) on delete set null;
alter table escala_funcionarios add column if not exists folga_travada boolean not null default false;

-- Aproveita o texto livre que já existia em "setor": vira um setor cadastrado e o funcionário aponta pra ele.
do $$
begin
  if exists (select 1 from information_schema.columns where table_name = 'escala_funcionarios' and column_name = 'setor') then
    insert into escala_setores (nome)
      select distinct trim(setor) from escala_funcionarios
      where trim(setor) <> '' and trim(setor) not in (select nome from escala_setores);
    update escala_funcionarios f set setor_id = s.id from escala_setores s where s.nome = trim(f.setor) and f.setor_id is null;
    alter table escala_funcionarios drop column setor;
  end if;
end $$;

-- Só guarda a DECISÃO sobre um feriado (os nacionais/móveis são calculados no app):
--  - local = true: feriado cadastrado à mão (estadual, municipal, ponto facultativo);
--  - local = false: só registra o tratamento escolhido pra um feriado nacional.
-- tratamento: 'fechado' (ninguém trabalha), 'trabalha' (só marca), 'compensatoria' (trabalha e gera folga a compensar).
create table if not exists escala_feriados (
  id uuid primary key default gen_random_uuid(),
  data date not null unique,
  nome text not null,
  tratamento text not null default 'fechado' check (tratamento in ('fechado', 'trabalha', 'compensatoria')),
  local boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists escala_afastamentos (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  tipo text not null check (tipo in ('ferias', 'atestado', 'outro')),
  data_inicio date not null,
  data_fim date not null,
  observacao text not null default '',
  criado_em timestamptz not null default now(),
  check (data_fim >= data_inicio)
);

alter table escala_setores enable row level security;
alter table escala_feriados enable row level security;
alter table escala_afastamentos enable row level security;

drop policy if exists somente_autenticado_escala_setores on escala_setores;
create policy somente_autenticado_escala_setores on escala_setores for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
drop policy if exists somente_autenticado_escala_feriados on escala_feriados;
create policy somente_autenticado_escala_feriados on escala_feriados for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
drop policy if exists somente_autenticado_escala_afastamentos on escala_afastamentos;
create policy somente_autenticado_escala_afastamentos on escala_afastamentos for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
