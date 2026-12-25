-- 004: bucket untuk foto warung, foto menu, dan gambar QRIS.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'stall-assets',
  'stall-assets',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Public read stall assets" on storage.objects;
drop policy if exists "Owner uploads stall assets" on storage.objects;
drop policy if exists "Owner updates stall assets" on storage.objects;
drop policy if exists "Owner deletes stall assets" on storage.objects;

create policy "Public read stall assets" on storage.objects
  for select using (bucket_id = 'stall-assets');

create policy "Owner uploads stall assets" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'stall-assets'
    and (storage.foldername(name))[1] = 'stall'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

create policy "Owner updates stall assets" on storage.objects
  for update to authenticated
  using (bucket_id = 'stall-assets' and (storage.foldername(name))[2] = auth.uid()::text)
  with check (bucket_id = 'stall-assets' and (storage.foldername(name))[2] = auth.uid()::text);

create policy "Owner deletes stall assets" on storage.objects
  for delete to authenticated
  using (bucket_id = 'stall-assets' and (storage.foldername(name))[2] = auth.uid()::text);
