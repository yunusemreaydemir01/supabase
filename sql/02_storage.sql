-- Bucket and access policies for question images.
-- First make sure Storage (OBS) shows "已开启" (enabled) in the RDS console.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-images', 'question-images', true, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

-- File path: <user id>/<file>. Users write only to their own folder.
create policy "question-images: upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'question-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "question-images: view own files" on storage.objects
  for select to authenticated
  using (bucket_id = 'question-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "question-images: delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'question-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
