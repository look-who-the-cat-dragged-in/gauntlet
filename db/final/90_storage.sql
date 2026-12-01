-- ---------------------------------------------------------------------------
-- 90 · Storage for stage images (and documents)
-- Files are public-by-URL but stored under random UUID names that are only
-- revealed to a player once they reach the stage that uses them. Nobody can
-- list the bucket, and only the game master can upload or delete.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
-- v3: PDFs too (rulebooks for the reading quiz), so the size cap is 50 MB.
values ('stage-media', 'stage-media', true, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "gauntlet media insert" on storage.objects;
drop policy if exists "gauntlet media update" on storage.objects;
drop policy if exists "gauntlet media delete" on storage.objects;

create policy "gauntlet media insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'stage-media' and public.is_game_admin());

create policy "gauntlet media update" on storage.objects
  for update to authenticated
  using (bucket_id = 'stage-media' and public.is_game_admin());

create policy "gauntlet media delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'stage-media' and public.is_game_admin());
