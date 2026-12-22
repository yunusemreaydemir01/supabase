-- Soru görselleri için bucket ve erişim kuralları.
-- Önce RDS konsolunda Storage (OBS) yapılandırmasının "已开启" (açık) olduğundan emin olun.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-images', 'question-images', true, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

-- Dosya yolu: <kullanıcı id>/<dosya>. Herkes yalnızca kendi klasörüne yazar.
create policy "question-images: kendi klasörüne yükler" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'question-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "question-images: kendi dosyasını görür" on storage.objects
  for select to authenticated
  using (bucket_id = 'question-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "question-images: kendi dosyasını siler" on storage.objects
  for delete to authenticated
  using (bucket_id = 'question-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
