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
