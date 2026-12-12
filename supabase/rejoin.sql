-- Rejoin needs the teacher's OK. Applied as migration "rejoin".
-- Before: anyone who knew the code and a student's name could rejoin that student's unfinished
-- test, taking over the session. Now a second join makes a request; the teacher allows or
-- refuses it on the Results page; only then does the new device get the session. The first
-- device keeps working until the teacher allows the move. (A reload on the same device never
-- needs this: it resumes with its own saved session.)

create table if not exists rejoin_requests (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references attempts on delete cascade,
  token_hash text not null,
  status text not null default 'pending' check (status in ('pending', 'allowed', 'refused')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table rejoin_requests enable row level security;
revoke all on rejoin_requests from anon, authenticated;
grant select on rejoin_requests to authenticated;
drop policy if exists "school rejoin requests" on rejoin_requests;
create policy "school rejoin requests" on rejoin_requests for select to authenticated
  using (exists (select 1 from attempts a join tests t on t.id = a.test_id where a.id = attempt_id and t.school_id = my_school()));

create or replace function start_payload(t tests, a attempts, tok text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('attempt_id', a.id, 'token', tok, 'started_at', a.started_at, 'server_now', now(),
    'title', t.title, 'language', t.language, 'duration_min', t.duration_min, 'extra_time', t.extra_time,
    'total_minutes', test_total_minutes(t), 'questions', student_questions(t.questions));
$$;
revoke execute on function start_payload(tests, attempts, text) from public, anon, authenticated;

create or replace function student_start(code text, student_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t tests; a attempts; tok text; r rejoin_requests;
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
    -- Already started somewhere: ask the teacher before handing over the session.
    insert into rejoin_requests(attempt_id, token_hash) values (a.id, encode(digest(tok, 'sha256'), 'hex')) returning * into r;
    return jsonb_build_object('needs_approval', true, 'request_id', r.id, 'request_token', tok, 'title', t.title);
  end if;
  insert into attempts(test_id, student_id, token_hash) values (t.id, student_start.student_id, encode(digest(tok, 'sha256'), 'hex')) returning * into a;
  insert into events(attempt_id, seq, kind, data, prev_hash, hash) values (a.id, 0, 'joined', '{}'::jsonb, '', '');
  return start_payload(t, a, tok);
end $$;
grant execute on function student_start(text, uuid) to anon, authenticated;

/** The waiting device asks: still pending, refused, or allowed (then it gets the session). */
create or replace function student_rejoin_status(request_id uuid, request_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r rejoin_requests; a attempts; t tests;
begin
  select * into r from rejoin_requests where id = request_id;
  if not found or r.token_hash <> encode(digest(coalesce(request_token, ''), 'sha256'), 'hex') then
    raise exception 'Request not found.';
  end if;
  if r.status = 'pending' then return jsonb_build_object('pending', true); end if;
  if r.status = 'refused' then return jsonb_build_object('refused', true); end if;
  select * into a from attempts where id = r.attempt_id;
  select * into t from tests where id = a.test_id;
  if a.submitted_at is not null then
    return jsonb_build_object('submitted', true, 'attempt_id', a.id, 'seal', upper(substr(a.head_hash, 1, 8)));
  end if;
  -- Hand the session to this device; the old device's saves stop working from now.
  update attempts set token_hash = r.token_hash where id = a.id returning * into a;
  insert into events(attempt_id, seq, kind, data, prev_hash, hash) values (a.id, 0, 'rejoined', jsonb_build_object('request', r.id), '', '');
  return start_payload(t, a, request_token);
end $$;
revoke execute on function student_rejoin_status(uuid, text) from public;
grant execute on function student_rejoin_status(uuid, text) to anon, authenticated;

/** Teacher: allow or refuse a rejoin for their own school's student. */
create or replace function decide_rejoin(request_id uuid, allow boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update rejoin_requests r set status = case when allow then 'allowed' else 'refused' end, decided_at = now()
  where r.id = request_id and r.status = 'pending'
    and exists (select 1 from attempts a join tests t on t.id = a.test_id where a.id = r.attempt_id and t.school_id = my_school());
  if not found then raise exception 'This request is not pending, or not in your school.'; end if;
end $$;
revoke execute on function decide_rejoin(uuid, boolean) from public, anon;
grant execute on function decide_rejoin(uuid, boolean) to authenticated;
