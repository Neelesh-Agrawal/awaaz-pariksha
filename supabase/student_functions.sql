-- Migration "student_functions" (applied 11 Dec 2026 to project dwlsrxxmljgvlsaeywwh). Run after schema.sql.
-- Students never sign in and never touch tables directly. They use these functions, which
-- check the 6-digit test code and (after joining) a secret session token.
-- Tested in the database: find, name/roll matching, questions without answers, wrong token
-- refused, events after submit refused, rejoin after submit returns the seal.

create or replace function test_total_minutes(t tests) returns int
language sql immutable set search_path = public as $$
  select case when t.duration_min <= 0 then 0
              when t.extra_time then t.duration_min + greatest(5, ceil(t.duration_min * 20.0 / 60 / 5)::int * 5)
              else t.duration_min end
$$;

create or replace function student_questions(q jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('type', e->>'type', 'text', e->>'text', 'marks', e->'marks',
           'options', case when e->>'type' = 'mcq' then coalesce(e->'options', '[]'::jsonb) else '[]'::jsonb end) order by i), '[]'::jsonb)
  from jsonb_array_elements(q) with ordinality as x(e, i)
$$;

create or replace function student_find_test(code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('test_id', t.id, 'title', t.title, 'subject', t.subject, 'language', t.language,
           'duration_min', t.duration_min, 'extra_time', t.extra_time, 'total_minutes', test_total_minutes(t),
           'questions', jsonb_array_length(t.questions),
           'class', case when c.id is null then null else trim(c.name || ' ' || c.section) end)
  from tests t left join classes c on c.id = t.class_id
  where t.code = student_find_test.code and t.status = 'published'
$$;

create or replace function student_match(code text, spoken text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  with t as (select class_id from tests where tests.code = student_match.code and status = 'published'),
       said as (select lower(trim(regexp_replace(coalesce(spoken, ''), '[^[:alnum:][:space:]]', ' ', 'g'))) as s),
       scored as (
         select s.id, s.roll, s.name,
                greatest(similarity(lower(s.name), (select s from said)),
                         word_similarity(lower(s.name), (select s from said)),
                         case when lower(s.roll) = (select s from said)
                                or (select s from said) ~ ('(^|\s)' || lower(s.roll) || '($|\s)') then 1.0 else 0 end) as score
         from students s join t on s.class_id = t.class_id)
  select coalesce(jsonb_agg(jsonb_build_object('student_id', id, 'roll', roll, 'name', name, 'score', round(score::numeric, 2)) order by score desc), '[]'::jsonb)
  from (select * from scored where score >= 0.3 order by score desc limit 3) top
$$;

create or replace function student_start(code text, student_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t tests; a attempts; tok text;
begin
  select * into t from tests where tests.code = student_start.code and status = 'published';
  if not found then raise exception 'No published test has this code.'; end if;
  if not exists (select 1 from students s where s.id = student_start.student_id and s.class_id = t.class_id) then
    raise exception 'This student is not in the class for this test.';
  end if;
  tok := encode(gen_random_bytes(24), 'hex');
  select * into a from attempts where test_id = t.id and attempts.student_id = student_start.student_id;
  if found then
    if a.submitted_at is not null then
      return jsonb_build_object('submitted', true, 'attempt_id', a.id, 'seal', upper(substr(a.head_hash, 1, 8)));
    end if;
    update attempts set token_hash = encode(digest(tok, 'sha256'), 'hex') where id = a.id returning * into a;
  else
    insert into attempts(test_id, student_id, token_hash) values (t.id, student_start.student_id, encode(digest(tok, 'sha256'), 'hex')) returning * into a;
    insert into events(attempt_id, seq, kind, data, prev_hash, hash) values (a.id, 0, 'joined', '{}'::jsonb, '', '');
  end if;
  return jsonb_build_object('attempt_id', a.id, 'token', tok, 'started_at', a.started_at, 'server_now', now(),
    'title', t.title, 'language', t.language, 'duration_min', t.duration_min, 'extra_time', t.extra_time,
    'total_minutes', test_total_minutes(t), 'questions', student_questions(t.questions));
end $$;

create or replace function student_check(attempt_id uuid, token text) returns attempts
language plpgsql stable security definer set search_path = public, extensions as $$
declare a attempts;
begin
  select * into a from attempts where id = student_check.attempt_id;
  if not found or a.token_hash <> encode(digest(coalesce(token, ''), 'sha256'), 'hex') then
    raise exception 'Session not valid. Join the test again.';
  end if;
  return a;
end $$;

create or replace function student_event(attempt_id uuid, token text, kind text, data jsonb, client_time timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a attempts; t tests; mins int; e events;
begin
  a := student_check(attempt_id, token);
  select * into t from tests where id = a.test_id;
  mins := test_total_minutes(t);
  if mins > 0 and now() > a.started_at + make_interval(mins => mins + 2) then
    raise exception 'Time is up.';
  end if;
  insert into events(attempt_id, seq, kind, data, client_time, prev_hash, hash)
    values (a.id, 0, left(kind, 40), coalesce(data, '{}'::jsonb), client_time, '', '') returning * into e;
  return jsonb_build_object('seq', e.seq, 'hash', e.hash);
end $$;

create or replace function student_resume(attempt_id uuid, token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a attempts; t tests; snap jsonb;
begin
  a := student_check(attempt_id, token);
  select * into t from tests where id = a.test_id;
  select data into snap from events where events.attempt_id = a.id and kind = 'answers' order by seq desc limit 1;
  return jsonb_build_object('started_at', a.started_at, 'server_now', now(), 'total_minutes', test_total_minutes(t),
    'submitted', a.submitted_at is not null, 'snapshot', snap);
end $$;

create or replace function student_submit(attempt_id uuid, token text, data jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a attempts; e events;
begin
  a := student_check(attempt_id, token);
  if a.submitted_at is not null then
    return jsonb_build_object('head_hash', a.head_hash, 'seal', upper(substr(a.head_hash, 1, 8)), 'already', true);
  end if;
  insert into events(attempt_id, seq, kind, data, prev_hash, hash) values (a.id, 0, 'submit', coalesce(data, '{}'::jsonb), '', '') returning * into e;
  update attempts set submitted_at = now(), head_hash = e.hash where id = a.id;
  return jsonb_build_object('head_hash', e.hash, 'seal', upper(substr(e.hash, 1, 8)), 'submitted_at', now());
end $$;

revoke execute on function test_total_minutes(tests) from public, anon, authenticated;
revoke execute on function student_questions(jsonb) from public, anon, authenticated;
revoke execute on function student_check(uuid, text) from public, anon, authenticated;
grant execute on function student_find_test(text) to anon, authenticated;
grant execute on function student_match(text, text) to anon, authenticated;
grant execute on function student_start(text, uuid) to anon, authenticated;
grant execute on function student_event(uuid, text, text, jsonb, timestamptz) to anon, authenticated;
grant execute on function student_resume(uuid, text) to anon, authenticated;
grant execute on function student_submit(uuid, text, jsonb) to anon, authenticated;
