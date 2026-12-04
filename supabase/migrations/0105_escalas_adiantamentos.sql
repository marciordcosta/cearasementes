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
