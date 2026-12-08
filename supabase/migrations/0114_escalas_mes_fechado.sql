-- =====================================================================
-- Mês fechado: a apuração de cada dia fica guardada, por funcionário.
-- O administrador fecha e reabre; o funcionário só lê o dele.
--
-- Roda inteiro de uma vez; pode rodar de novo sem problema.
-- =====================================================================

create table if not exists escala_fechamentos (
  funcionario_id uuid not null references escala_funcionarios(id) on delete cascade,
  mes text not null,
  dias jsonb not null,
  quem text not null default '',
  fechado_em timestamptz not null default now(),
  primary key (funcionario_id, mes)
);

alter table escala_fechamentos enable row level security;
drop policy if exists admin_tudo on escala_fechamentos;
create policy admin_tudo on escala_fechamentos for all using (eh_admin()) with check (eh_admin());
drop policy if exists le_o_seu on escala_fechamentos;
create policy le_o_seu on escala_fechamentos for select using (funcionario_id = meu_funcionario());
