-- Practice from the teacher's papers. Applied as migration "practice".
alter table tests add column if not exists practice boolean not null default false;

-- A paper the teacher has opened for practice: its questions only (no answers or marking
-- points), found by its code. Nothing is saved for practice.
create or replace function student_practice(code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', t.title, 'subject', t.subject, 'language', t.language,
                            'questions', student_questions(t.questions))
  from tests t
  where t.code = student_practice.code and t.practice and t.code is not null
  limit 1;
$$;
revoke execute on function student_practice(text) from public;
grant execute on function student_practice(text) to anon, authenticated;
