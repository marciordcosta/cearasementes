-- =====================================================================
-- Prévia do sorteio guardada no banco, uma por mês, para continuar em
-- qualquer computador. Só o administrador lê e grava.
--
-- Roda inteiro de uma vez; pode rodar de novo sem problema.
-- =====================================================================

create table if not exists escala_previas (
  mes text primary key,
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);

alter table escala_previas enable row level security;
drop policy if exists admin_tudo on escala_previas;
create policy admin_tudo on escala_previas for all using (eh_admin()) with check (eh_admin());
