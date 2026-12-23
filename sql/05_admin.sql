-- Admin role: admins can delete any question. The rule lives in the database (RLS),
-- so hiding or showing a button in the app does not change who can delete.
--
-- 1. Sign up in the app with the account that should become admin.
-- 2. Replace YOUR_EMAIL below with that account's email.
-- 3. Run all of this in the SQL Editor. Safe to run again, for example to add another admin.

begin;

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- The API can only read this table. Admins are added here, in the SQL Editor.
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
alter table public.admins enable row level security;

drop policy if exists "Users see whether they are admin" on public.admins;
create policy "Users see whether they are admin" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Admins delete any question" on public.questions;
create policy "Admins delete any question" on public.questions
  for delete to authenticated
  using (exists (select from public.admins where user_id = (select auth.uid())));

commit;

do $$
declare
  admin_email constant text := 'YOUR_EMAIL';
  admin_id uuid;
begin
  select id into admin_id from auth.users where lower(email) = lower(admin_email);
  if admin_id is null then
    raise exception 'No account with the email "%". Sign up in the app first, then run this again.', admin_email;
  end if;
  insert into public.admins (user_id) values (admin_id) on conflict do nothing;
end $$;

-- Lets admins remove the images of deleted questions too.
begin;
drop policy if exists "question-images: admins view all" on storage.objects;
create policy "question-images: admins view all" on storage.objects
  for select to authenticated
  using (bucket_id = 'question-images' and exists (select from public.admins where user_id = (select auth.uid())));
drop policy if exists "question-images: admins delete all" on storage.objects;
create policy "question-images: admins delete all" on storage.objects
  for delete to authenticated
  using (bucket_id = 'question-images' and exists (select from public.admins where user_id = (select auth.uid())));
commit;

notify pgrst, 'reload schema';

select u.email as admin from public.admins a join auth.users u on u.id = a.user_id;
