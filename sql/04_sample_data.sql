-- ============================================================
-- SAMPLE DATA: 12 sample users, 8 questions and their votes.
-- Safe to run again; it replaces only its own sample records.
-- Sample users have no password, so nobody can sign in as them.
-- To clean up, run only this line:
--   delete from auth.users where email like 'sample%@example.com';
-- ============================================================
begin;

delete from auth.users where email like 'sample%@example.com';  -- also deletes their questions and votes

insert into auth.users (
  instance_id, id, aud, role, email, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
       'sample' || n || '@example.com', now(),
       '{"provider":"email","providers":["email"]}', jsonb_build_object('display_name', name),
       now(), now(), '', '', '', ''
from unnest(array['Alice','Michael','Sophie','James','Emma','Daniel','Olivia','Lucas','Grace','Henry','Chloe','Noah'])
     with ordinality as k(name, n);

-- author: the sample user who asks, votes: how many sample users vote for it
create temp table sample_question on commit drop as
select * from (values
  (1, 11, 95, 'How does RDS Supabase differ from open-source Supabase?'),
  (2,  9, 82, 'How many concurrent connections can Realtime handle?'),
  (3,  8, 70, 'How do I migrate my existing PostgreSQL database?'),
  (4,  6, 58, 'Do RLS policies slow down queries?'),
  (5,  5, 41, 'How are uploaded images stored in OBS?'),
  (6,  4, 27, 'How do I use FunctionGraph instead of Edge Functions?'),
  (7,  2, 14, 'Does restoring a backup also bring back user accounts?'),
  (8,  1,  5, 'Can we find similar questions with pgvector?')
) as s(author, votes, minutes_ago, body);

insert into public.questions (user_id, author_name, body, created_at)
select u.id, u.raw_user_meta_data ->> 'display_name', s.body, now() - make_interval(mins => s.minutes_ago)
from sample_question s join auth.users u on u.email = 'sample' || s.author || '@example.com';

-- The trigger keeps vote_count up to date.
insert into public.votes (question_id, user_id)
select q.id, u.id
from sample_question s
join auth.users author on author.email = 'sample' || s.author || '@example.com'
join public.questions q on q.user_id = author.id
cross join lateral generate_series(1, s.votes) as n
join auth.users u on u.email = 'sample' || n || '@example.com';

commit;

select vote_count as votes, author_name as author, body as question
from public.questions order by vote_count desc;
