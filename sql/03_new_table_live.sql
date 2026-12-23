-- ON STAGE: create the table live, then type
--   announcements?select=*
-- into the "Try the API" box on the site. The API is ready with no backend code.

create table public.announcements (
  id    bigint generated always as identity primary key,
  message text not null
);
alter table public.announcements enable row level security;
create policy "Anyone can read announcements" on public.announcements
  for select to anon, authenticated using (true);
grant select on public.announcements to anon, authenticated;

insert into public.announcements (message) values ('Hello! This row was just added.');
notify pgrst, 'reload schema';

-- To clean up after a rehearsal:  drop table public.announcements;
