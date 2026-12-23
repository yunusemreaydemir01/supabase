-- Live Q&A: tables, row level security (RLS) and Realtime.
-- Run once in the SQL Editor of the Supabase dashboard.

begin;

create table public.questions (
  id          bigint generated always as identity primary key,
  -- user_id and author_name are not taken from the client; they come from the session token (JWT).
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text not null default left(coalesce(
                nullif(auth.jwt() -> 'user_metadata' ->> 'display_name', ''),
                nullif(auth.jwt() -> 'user_metadata' ->> 'user_name', ''),
                'Participant'), 40),
  body        text not null check (char_length(btrim(body)) between 1 and 500),
  image_path  text,
  vote_count  integer not null default 0,
  created_at  timestamptz not null default now(),
  -- The image must come from the author's own folder.
  constraint image_in_own_folder check (image_path like user_id::text || '/%')
);

create table public.votes (
  question_id bigint not null references public.questions (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (question_id, user_id)   -- one vote per person per question
);

create index on public.questions (user_id);
create index on public.votes (user_id);

-- The database keeps the vote count, so each vote becomes a single UPDATE
-- on questions that Realtime broadcasts.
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

-- API privileges: clients can write only the columns they need.
revoke all on public.questions, public.votes from anon, authenticated;
grant select on public.questions to anon, authenticated;
grant insert (body, image_path), delete on public.questions to authenticated;
grant select, insert (question_id), delete on public.votes to authenticated;

-- Row level security
alter table public.questions enable row level security;
alter table public.votes enable row level security;

create policy "Anyone can read questions" on public.questions
  for select to anon, authenticated using (true);
create policy "Users ask questions as themselves" on public.questions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users delete only their own questions" on public.questions
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users see their own votes" on public.votes
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users vote as themselves" on public.votes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users remove their own votes" on public.votes
  for delete to authenticated using (user_id = (select auth.uid()));

-- Realtime: publish changes to the questions table
do $$
begin
  if not exists (select from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;
alter publication supabase_realtime add table public.questions;

commit;

notify pgrst, 'reload schema';
