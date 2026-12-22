-- SAHNEDE: tabloyu canlı oluşturun, ardından sitedeki "API dene" kutusuna
--   duyurular?select=*
-- yazıp gönderin. Backend kodu yazmadan API hazır.

create table public.duyurular (
  id    bigint generated always as identity primary key,
  metin text not null
);
alter table public.duyurular enable row level security;
create policy "Duyuruları herkes okur" on public.duyurular
  for select to anon, authenticated using (true);
grant select on public.duyurular to anon, authenticated;

insert into public.duyurular (metin) values ('Merhaba! Bu satır az önce eklendi.');
notify pgrst, 'reload schema';

-- Provadan sonra temizlemek için:  drop table public.duyurular;
