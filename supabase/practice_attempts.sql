-- Practice the teacher can see. Applied as migration "practice_attempts".
-- A student who joined a class test with their name can practise that class's practice papers;
-- each finished practice is saved here so the teacher can see how they did. The built-in practice
-- paper (no class) is never sent anywhere.
create table if not exists practice_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests on delete cascade,
  student_id uuid not null references students on delete cascade,
  submitted_at timestamptz not null default now(),
  data jsonb not null default '{}'::jsonb,       -- { answers, choices, doubts }: the student's words, never changed
  marks jsonb,                                  -- AI suggestions and the teacher's marks (teacher only)
  check (pg_column_size(data) < 400000)
);
create index if not exists practice_attempts_test on practice_attempts (test_id, submitted_at desc);
alter table practice_attempts enable row level security;

drop policy if exists "school practice" on practice_attempts;
create policy "school practice" on practice_attempts for select
  using (exists (select 1 from tests t where t.id = test_id and t.school_id = my_school()));
drop policy if exists "school practice marks" on practice_attempts;
create policy "school practice marks" on practice_attempts for update
  using (exists (select 1 from tests t where t.id = test_id and t.school_id = my_school()))
  with check (exists (select 1 from tests t where t.id = test_id and t.school_id = my_school()));
-- Teachers may only change marks, never the student's words.
revoke update on practice_attempts from authenticated;
revoke all on practice_attempts from anon;
grant select on practice_attempts to authenticated;
grant update (marks) on practice_attempts to authenticated;

-- The student proves who they are with the session token of a test they joined in the same class.
create or replace function student_practice_submit(attempt_id uuid, token text, code text, data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a attempts; sid uuid; cls uuid; p tests; n int; pid uuid;
begin
  a := student_check(attempt_id, token);
  sid := a.student_id;
  select class_id into cls from students where id = sid;
  select * into p from tests where tests.code = student_practice_submit.code and practice and class_id = cls limit 1;
  if not found then raise exception 'This practice paper is not open for your class.'; end if;
  select count(*) into n from practice_attempts where test_id = p.id and student_id = sid and submitted_at > now() - interval '1 day';
  if n >= 20 then raise exception 'Too many practice saves today. Your practice is still on this device.'; end if;
  insert into practice_attempts(test_id, student_id, data)
    values (p.id, sid, jsonb_build_object('answers', coalesce(data->'answers', '[]'::jsonb), 'choices', coalesce(data->'choices', '[]'::jsonb), 'doubts', coalesce(data->'doubts', '[]'::jsonb)))
    returning id into pid;
  return jsonb_build_object('ok', true, 'id', pid);
end $$;
revoke execute on function student_practice_submit(uuid, text, text, jsonb) from public;
grant execute on function student_practice_submit(uuid, text, text, jsonb) to anon, authenticated;
