-- PediFlow SaaS — Bucket público para logotipos de clínicas (com escrita restrita ao tenant)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'clinic-logos',
  'clinic-logos',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do nothing;

create policy "clinic_logos_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'clinic-logos');

create policy "clinic_logos_tenant_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'clinic-logos'
    and public.has_tenant_access(((storage.foldername(name))[1])::uuid, array['owner', 'admin'])
  );

create policy "clinic_logos_tenant_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'clinic-logos'
    and public.has_tenant_access(((storage.foldername(name))[1])::uuid, array['owner', 'admin'])
  );

create policy "clinic_logos_tenant_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'clinic-logos'
    and public.has_tenant_access(((storage.foldername(name))[1])::uuid, array['owner', 'admin'])
  );
