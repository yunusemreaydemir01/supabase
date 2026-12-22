-- Canlı soru-cevap: tablolar, satır güvenliği (RLS) ve Realtime.
-- Supabase panelindeki SQL Editor'de bir kez çalıştırın.

begin;

create table public.questions (
  id          bigint generated always as identity primary key,
  -- user_id ve author_name istemciden alınmaz; oturum jetonundan (JWT) dolar.
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text not null default left(coalesce(
                nullif(auth.jwt() -> 'user_metadata' ->> 'display_name', ''),
                nullif(auth.jwt() -> 'user_metadata' ->> 'user_name', ''),
                'Katılımcı'), 40),
  body        text not null check (char_length(btrim(body)) between 1 and 500),
  image_path  text,
  vote_count  integer not null default 0,
  created_at  timestamptz not null default now(),
  -- Görsel yalnızca soruyu soranın kendi klasöründen olabilir.
  constraint image_in_own_folder check (image_path like user_id::text || '/%')
);

create table public.votes (
  question_id bigint not null references public.questions (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (question_id, user_id)   -- bir kişi bir soruya tek oy
);

create index on public.questions (user_id);
create index on public.votes (user_id);

-- Oy sayısını veritabanı tutar. Böylece her oy, questions tablosunda
-- Realtime ile yayılan tek bir UPDATE olur.
create function public.sync_vote_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.questions set vote_count = vote_count + 1 where id = new.question_id;
  else
    update public.questions set vote_count = vote_count - 1 where id = old.question_id;
  end if;
  return null;
end $$;

create trigger votes_sync_count
after insert or delete on public.votes
for each row execute function public.sync_vote_count();

-- API yetkileri: istemci yalnızca gereken sütunları yazabilir.
revoke all on public.questions, public.votes from anon, authenticated;
grant select on public.questions to anon, authenticated;
grant insert (body, image_path), delete on public.questions to authenticated;
grant select, insert (question_id), delete on public.votes to authenticated;

-- Satır güvenliği
alter table public.questions enable row level security;
alter table public.votes enable row level security;

create policy "Soruları herkes okur" on public.questions
  for select to anon, authenticated using (true);
create policy "Kişi kendi adına soru sorar" on public.questions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Kişi yalnızca kendi sorusunu siler" on public.questions
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "Kişi kendi oylarını görür" on public.votes
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Kişi kendi adına oy verir" on public.votes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Kişi kendi oyunu geri alır" on public.votes
  for delete to authenticated using (user_id = (select auth.uid()));

-- Realtime: questions tablosundaki değişiklikleri yayınla
do $$
begin
  if not exists (select from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;
alter publication supabase_realtime add table public.questions;

commit;

notify pgrst, 'reload schema';
