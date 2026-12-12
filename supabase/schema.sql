-- Awaaz Pariksha database (Supabase / Postgres).
-- Run once in the Supabase SQL editor (Project → SQL → New query → paste → Run).
-- Safe to re-run: everything uses "if not exists" or "create or replace".
--
-- Who can do what:
--   * Teachers sign in with an email code (Supabase Auth). A teacher belongs to one school and
--     sees only that school's classes, students, tests, attempts and marks (row-level security).
--   * Students never sign in. They reach their test through security-definer functions that take
--     the 6-digit test code (added in block 2).
--   * The events table is append-only and hash-chained: each row stores the hash of the row
--     before it, so changing, removing or reordering any past event breaks every later hash.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ───────────────────────────── schools and teachers ─────────────────────────────

create table if not exists schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  created_at timestamptz not null default now()
);

create table if not exists teachers (
  id uuid primary key references auth.users on delete cascade,
  school_id uuid not null references schools on delete cascade,
  name text not null check (length(name) between 1 and 120),
  created_at timestamptz not null default now()
);

-- The school of the teacher who is signed in (null for anyone else).
create or replace function my_school() returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from teachers where id = auth.uid()
$$;

-- First sign-in: create the school and the teacher's row. Does nothing if the teacher exists.
create or replace function onboard(school_name text, teacher_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select school_id into sid from teachers where id = auth.uid();
  if sid is not null then return sid; end if;
  insert into schools(name) values (trim(school_name)) returning id into sid;
  insert into teachers(id, school_id, name) values (auth.uid(), sid, trim(teacher_name));
  return sid;
end $$;

-- ───────────────────────────── classes and students ─────────────────────────────

create table if not exists classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools on delete cascade default my_school(),
  name text not null check (length(name) between 1 and 60),       -- e.g. "Class 8"
  section text not null default '' check (length(section) <= 20),  -- e.g. "B"
  created_at timestamptz not null default now()
);

create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes on delete cascade,
  roll text not null check (length(roll) between 1 and 20),
  name text not null check (length(name) between 1 and 120),
  unique (class_id, roll)
);
create index if not exists students_name_trgm on students using gin (name extensions.gin_trgm_ops);

-- ───────────────────────────── tests ─────────────────────────────

create table if not exists tests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools on delete cascade default my_school(),
  class_id uuid references classes on delete set null,
  teacher_id uuid references teachers on delete set null default auth.uid(),
  title text not null default '',
  subject text not null default '',
  board text not null default '',
  chapters text not null default '',
  syllabus text not null default '',
  language text not null default 'en-IN',
  duration_min int not null default 0 check (duration_min between 0 and 600),
  extra_time boolean not null default true,
  total_marks numeric not null default 0,
  source text not null default 'ai' check (source in ('ai', 'pdf', 'typed')),
  questions jsonb not null default '[]',   -- [{type, text, marks, options, answer_index, chapter, concept, rubric:[{point, marks}], model_answer}]
  warnings jsonb not null default '[]',
  request jsonb,                           -- what the teacher asked the AI for (to ask for a new draft)
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  code text unique check (code ~ '^[0-9]{6}$'),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function touch_updated() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists tests_touch on tests;
create trigger tests_touch before update on tests for each row execute function touch_updated();

-- Publish a test with a fresh 6-digit code (or the preferred one, if free).
create or replace function publish_test(test_id uuid, preferred text default null) returns text
language plpgsql security definer set search_path = public as $$
declare c text; tries int := 0;
begin
  if not exists (select 1 from tests where id = test_id and school_id = my_school()) then
    raise exception 'not your test';
  end if;
  select code into c from tests where id = test_id;
  if c is null then
    if preferred ~ '^[0-9]{6}$' and not exists (select 1 from tests where code = preferred) then
      c := preferred;
    else
      loop
        c := (floor(random() * 900000) + 100000)::int::text;
        exit when not exists (select 1 from tests where code = c);
        tries := tries + 1;
        if tries > 50 then raise exception 'no free code'; end if;
      end loop;
    end if;
  end if;
  update tests set status = 'published', code = c, published_at = coalesce(published_at, now()) where id = test_id;
  return c;
end $$;

-- ───────────────────────────── attempts and the sealed log ─────────────────────────────

create table if not exists attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests on delete cascade,
  student_id uuid not null references students on delete cascade,
  token_hash text not null,                  -- hash of the student's session token
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  head_hash text,                            -- last event hash at submit
  receipt jsonb,                             -- server-signed receipt (block 3)
  unique (test_id, student_id)
);

create table if not exists events (
  id bigserial primary key,
  attempt_id uuid not null references attempts on delete cascade,
  seq int not null,
  kind text not null check (length(kind) between 1 and 40),
  data jsonb not null default '{}',
  client_time timestamptz,
  server_time timestamptz not null default now(),
  prev_hash text not null,
  hash text not null,
  unique (attempt_id, seq)
);

-- Every new event gets the next number, the server's time and a hash over the previous hash.
create or replace function events_chain() returns trigger
language plpgsql security definer set search_path = public as $$
declare prev text; n int; done timestamptz;
begin
  select submitted_at into done from attempts where id = new.attempt_id for update;  -- one writer at a time
  if not found then raise exception 'no such attempt'; end if;
  if done is not null then raise exception 'attempt already submitted'; end if;
  select hash, seq into prev, n from events where attempt_id = new.attempt_id order by seq desc limit 1;
  new.seq := coalesce(n, 0) + 1;
  new.prev_hash := coalesce(prev, encode(extensions.digest('awaaz/v1/' || new.attempt_id::text, 'sha256'), 'hex'));
  new.server_time := now();
  new.hash := encode(extensions.digest(
    new.prev_hash || E'\n' || new.seq::text || E'\n' || new.kind || E'\n' || new.data::text || E'\n' ||
    to_char(new.server_time at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex');
  return new;
end $$;
drop trigger if exists events_chain on events;
create trigger events_chain before insert on events for each row execute function events_chain();

-- Nobody, not even an admin through the API, may change or delete a sealed event.
create or replace function events_frozen() returns trigger language plpgsql set search_path = public as $$
begin raise exception 'events are append-only'; end $$;
drop trigger if exists events_no_update on events;
create trigger events_no_update before update or delete on events for each row execute function events_frozen();

create table if not exists audio_clips (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references attempts on delete cascade,
  question_no int not null,
  sentence_no int not null,
  start_ms int not null,
  end_ms int not null,
  path text not null,                       -- in the private "audio" storage bucket
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  delete_after timestamptz not null default now() + interval '30 days'
);

-- ───────────────────────────── marks ─────────────────────────────

create table if not exists marks (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references attempts on delete cascade,
  question_no int not null,
  ai_marks numeric,
  ai_detail jsonb,                          -- [{point, awarded, evidence}] and feedback
  teacher_marks numeric,
  comment text not null default '',
  status text not null default 'suggested' check (status in ('suggested', 'approved', 'changed')),
  updated_at timestamptz not null default now(),
  unique (attempt_id, question_no)
);

create table if not exists mark_changes (
  id bigserial primary key,
  mark_id uuid not null references marks on delete cascade,
  teacher_id uuid default auth.uid(),
  old jsonb,
  new jsonb,
  at timestamptz not null default now()
);

create or replace function log_mark_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into mark_changes(mark_id, old, new) values (new.id, to_jsonb(old), to_jsonb(new));
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists marks_log on marks;
create trigger marks_log before update on marks for each row execute function log_mark_change();

-- ───────────────────────────── row-level security ─────────────────────────────

alter table schools enable row level security;
alter table teachers enable row level security;
alter table classes enable row level security;
alter table students enable row level security;
alter table tests enable row level security;
alter table attempts enable row level security;
alter table events enable row level security;
alter table audio_clips enable row level security;
alter table marks enable row level security;
alter table mark_changes enable row level security;

drop policy if exists "own school" on schools;
create policy "own school" on schools for select using (id = my_school());

drop policy if exists "same school teachers" on teachers;
create policy "same school teachers" on teachers for select using (school_id = my_school());

drop policy if exists "school classes" on classes;
create policy "school classes" on classes for all using (school_id = my_school()) with check (school_id = my_school());

drop policy if exists "school students" on students;
create policy "school students" on students for all
  using (exists (select 1 from classes c where c.id = class_id and c.school_id = my_school()))
  with check (exists (select 1 from classes c where c.id = class_id and c.school_id = my_school()));

drop policy if exists "school tests" on tests;
create policy "school tests" on tests for all using (school_id = my_school()) with check (school_id = my_school());

drop policy if exists "school attempts" on attempts;
create policy "school attempts" on attempts for select
  using (exists (select 1 from tests t where t.id = test_id and t.school_id = my_school()));

drop policy if exists "school events" on events;
create policy "school events" on events for select
  using (exists (select 1 from attempts a join tests t on t.id = a.test_id where a.id = attempt_id and t.school_id = my_school()));

drop policy if exists "school audio" on audio_clips;
create policy "school audio" on audio_clips for select
  using (exists (select 1 from attempts a join tests t on t.id = a.test_id where a.id = attempt_id and t.school_id = my_school()));

drop policy if exists "school marks" on marks;
create policy "school marks" on marks for all
  using (exists (select 1 from attempts a join tests t on t.id = a.test_id where a.id = attempt_id and t.school_id = my_school()))
  with check (exists (select 1 from attempts a join tests t on t.id = a.test_id where a.id = attempt_id and t.school_id = my_school()));

drop policy if exists "school mark changes" on mark_changes;
create policy "school mark changes" on mark_changes for select
  using (exists (select 1 from marks m join attempts a on a.id = m.attempt_id join tests t on t.id = a.test_id where m.id = mark_id and t.school_id = my_school()));

-- Events and audio are written only through the student functions (block 2), never directly.
revoke insert, update, delete on events from anon, authenticated;
revoke insert, update, delete on audio_clips from anon, authenticated;
revoke insert, update, delete on attempts from anon, authenticated;

-- ───────────────────────────── function access and storage ─────────────────────────────
-- (Applied on 11 Dec 2026 after Supabase's security advisor flagged these.)

-- Trigger functions run by themselves; nobody needs to call them through the API.
revoke execute on function events_chain() from public, anon, authenticated;
revoke execute on function log_mark_change() from public, anon, authenticated;
-- Teacher functions: signed-in teachers only, never anonymous visitors.
revoke execute on function my_school() from public, anon;
revoke execute on function onboard(text, text) from public, anon;
revoke execute on function publish_test(uuid, text) from public, anon;
grant execute on function my_school() to authenticated;
grant execute on function onboard(text, text) to authenticated;
grant execute on function publish_test(uuid, text) to authenticated;

-- Private bucket for the students' voice recordings (used from block 3).
insert into storage.buckets (id, name, public) values ('audio', 'audio', false) on conflict (id) do nothing;

-- ───────────────────────────── student functions (block 2, applied 11 Dec 2026) ─────────────────────────────
-- The full text of migration "student_functions" is in supabase/student_functions.sql.
