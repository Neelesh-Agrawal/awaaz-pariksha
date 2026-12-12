-- Block 3: marking. Applied as migration "marking".
-- The teacher's app writes AI suggestions and the teacher's own marks into `marks` (row-level
-- security in schema.sql limits this to the teacher's school; every change is logged in
-- mark_changes by the marks_log trigger). Students see their marks only after the teacher
-- publishes results for that test, and only for their own attempt (token checked).

alter table tests add column if not exists results_published_at timestamptz;

-- A mark row can be written only for a submitted attempt.
create or replace function marks_need_submit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from attempts where id = new.attempt_id and submitted_at is not null) then
    raise exception 'This attempt is not submitted yet.';
  end if;
  return new;
end $$;
drop trigger if exists marks_submitted on marks;
create trigger marks_submitted before insert on marks for each row execute function marks_need_submit();
revoke execute on function marks_need_submit() from public, anon, authenticated;

create or replace function student_results(attempt_id uuid, token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a attempts; t tests;
begin
  a := student_check(attempt_id, token);
  select * into t from tests where id = a.test_id;
  if a.submitted_at is null then
    return jsonb_build_object('status', 'not_submitted', 'title', t.title);
  end if;
  if t.results_published_at is null then
    return jsonb_build_object('status', 'waiting', 'title', t.title, 'seal', upper(left(a.head_hash, 8)));
  end if;
  return jsonb_build_object(
    'status', 'published',
    'title', t.title,
    'seal', upper(left(a.head_hash, 8)),
    'total_marks', t.total_marks,
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'question_no', m.question_no,
        'text', t.questions -> (m.question_no - 1) ->> 'text',
        'max', (t.questions -> (m.question_no - 1) ->> 'marks')::numeric,
        'marks', coalesce(m.teacher_marks, m.ai_marks),
        'feedback', coalesce(nullif(m.comment, ''), m.ai_detail ->> 'feedback', '')
      ) order by m.question_no), '[]'::jsonb)
      from marks m where m.attempt_id = a.id and m.status in ('approved', 'changed')
    )
  );
end $$;
revoke execute on function student_results(uuid, text) from public;
grant execute on function student_results(uuid, text) to anon, authenticated;

-- Fix (migration marking_waiting): published results show "waiting" for a student whose marks are not all settled.
create or replace function student_results(attempt_id uuid, token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a attempts; t tests; qs jsonb; n int;
begin
  a := student_check(attempt_id, token);
  select * into t from tests where id = a.test_id;
  if a.submitted_at is null then
    return jsonb_build_object('status', 'not_submitted', 'title', t.title);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'question_no', m.question_no,
      'text', t.questions -> (m.question_no - 1) ->> 'text',
      'max', (t.questions -> (m.question_no - 1) ->> 'marks')::numeric,
      'marks', coalesce(m.teacher_marks, m.ai_marks),
      'feedback', coalesce(nullif(m.comment, ''), m.ai_detail ->> 'feedback', '')
    ) order by m.question_no), '[]'::jsonb), count(*)
  into qs, n
  from marks m where m.attempt_id = a.id and m.status in ('approved', 'changed');
  if t.results_published_at is null or n = 0 or n < jsonb_array_length(coalesce(t.questions, '[]'::jsonb)) then
    return jsonb_build_object('status', 'waiting', 'title', t.title, 'seal', upper(left(a.head_hash, 8)));
  end if;
  return jsonb_build_object('status', 'published', 'title', t.title, 'seal', upper(left(a.head_hash, 8)),
    'total_marks', t.total_marks, 'questions', qs);
end $$;
revoke execute on function student_results(uuid, text) from public;
grant execute on function student_results(uuid, text) to anon, authenticated;
