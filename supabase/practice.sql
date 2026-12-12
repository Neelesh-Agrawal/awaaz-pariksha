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

-- Migration "practice_list": practice papers for the student's own class, found from any test code they have used.
create or replace function student_practice_list(code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'title', p.title, 'subject', p.subject, 'language', p.language,
           'questions', student_questions(p.questions)) order by p.updated_at desc), '[]'::jsonb)
  from tests t
  join tests p on p.class_id = t.class_id and p.practice and p.code is not null
  where t.code = student_practice_list.code;
$$;
revoke execute on function student_practice_list(text) from public;
grant execute on function student_practice_list(text) to anon, authenticated;
