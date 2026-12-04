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
