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
