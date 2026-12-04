-- Escalas: arquivo do atestado (foto ou PDF).
-- É dado de saúde: o bucket é PRIVADO (abre só por link temporário) e só o administrador acessa.
-- Se mudar o e-mail do administrador, ajustar aqui também.
alter table escala_afastamentos add column if not exists anexo_nome text not null default '';
alter table escala_afastamentos add column if not exists anexo_caminho text not null default '';

insert into storage.buckets (id, name, public, file_size_limit)
values ('atestados', 'atestados', false, 10485760)
on conflict (id) do nothing;

drop policy if exists admin_storage_atestados on storage.objects;
create policy admin_storage_atestados on storage.objects for all
  using (bucket_id = 'atestados' and lower(auth.jwt() ->> 'email') = 'marciordcosta@gmail.com')
  with check (bucket_id = 'atestados' and lower(auth.jwt() ->> 'email') = 'marciordcosta@gmail.com');
