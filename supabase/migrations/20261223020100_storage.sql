-- Private photo bucket. Pages show photos through short-lived signed links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('vehicle-media', 'vehicle-media', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']);

create policy vehicle_media_manage on storage.objects for all to authenticated
  using (bucket_id = 'vehicle-media' and private.has_permission('inventory.manage'))
  with check (bucket_id = 'vehicle-media' and private.has_permission('inventory.manage'));
-- Visitors: only photos of published vehicles (vehicle_images is filtered by its own policies).
create policy vehicle_media_read on storage.objects for select
  using (bucket_id = 'vehicle-media'
    and exists (select 1 from public.vehicle_images i where i.storage_path = objects.name));
