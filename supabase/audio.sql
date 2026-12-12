-- Recording per answer ("grounding"). Applied as migration "audio".
-- The student's browser records each stretch of dictation, hashes it (SHA-256), uploads it to
-- the private "audio" bucket under <attempt_id>/…, then calls student_audio(), which checks the
-- session token, stores one audio_clips row per sentence (with its offsets in the clip), and
-- appends an "audio" event carrying the hash to the tamper-evident log.
-- Teachers can listen only to their own school's recordings. Recordings (never the event log)
-- are deleted after 30 days: the teacher dashboard removes expired files on load, through the
-- policy below, so no secret key is needed anywhere.

create or replace function audio_upload_ok(name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from attempts a
    where a.id::text = split_part(name, '/', 1)
      and (a.submitted_at is null or a.submitted_at > now() - interval '15 minutes')
  );
$$;
revoke execute on function audio_upload_ok(text) from public;
grant execute on function audio_upload_ok(text) to anon, authenticated;

create or replace function audio_is_mine(name text, expired boolean default false) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from audio_clips c
    join attempts a on a.id = c.attempt_id
    join tests t on t.id = a.test_id
    where c.path = name and t.school_id = my_school()
      and (not expired or c.delete_after < now())
  );
$$;
revoke execute on function audio_is_mine(text, boolean) from public, anon;
grant execute on function audio_is_mine(text, boolean) to authenticated;

drop policy if exists "students upload answer audio" on storage.objects;
create policy "students upload answer audio" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'audio' and audio_upload_ok(name));

drop policy if exists "teachers play school audio" on storage.objects;
create policy "teachers play school audio" on storage.objects for select to authenticated
  using (bucket_id = 'audio' and audio_is_mine(name));

drop policy if exists "teachers remove expired audio" on storage.objects;
create policy "teachers remove expired audio" on storage.objects for delete to authenticated
  using (bucket_id = 'audio' and audio_is_mine(name, true));

create or replace function student_audio(attempt_id uuid, token text, question_no int, path text, sha256 text, duration_ms int, pieces jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare a attempts; p jsonb; i int := 0; chained boolean := true;
begin
  a := student_check(attempt_id, token);
  if split_part(path, '/', 1) <> a.id::text then raise exception 'Wrong recording path.'; end if;
  if sha256 !~ '^[0-9a-f]{64}$' then raise exception 'Bad recording hash.'; end if;
  if a.submitted_at is not null and a.submitted_at < now() - interval '15 minutes' then raise exception 'Too late to add a recording.'; end if;
  for p in select * from jsonb_array_elements(coalesce(pieces, '[]'::jsonb)) loop
    i := i + 1;
    exit when i > 200;
    insert into audio_clips(attempt_id, question_no, sentence_no, start_ms, end_ms, path, sha256)
    values (a.id, student_audio.question_no, coalesce((p ->> 'n')::int, i),
            greatest(0, coalesce((p ->> 'from')::int, 0)), greatest(0, coalesce((p ->> 'to')::int, 0)),
            student_audio.path, student_audio.sha256);
  end loop;
  if i = 0 then
    insert into audio_clips(attempt_id, question_no, sentence_no, start_ms, end_ms, path, sha256)
    values (a.id, student_audio.question_no, 0, 0, greatest(0, coalesce(duration_ms, 0)), student_audio.path, student_audio.sha256);
  end if;
  begin
    insert into events(attempt_id, seq, kind, data, client_time, prev_hash, hash)
    values (a.id, 0, 'audio', jsonb_build_object('q', student_audio.question_no, 'path', student_audio.path, 'sha256', student_audio.sha256, 'ms', duration_ms), now(), '', '');
  exception when others then
    chained := false; -- the attempt was already submitted: the clip is kept, outside the chain
  end;
  return jsonb_build_object('ok', true, 'chained', chained);
end $$;
revoke execute on function student_audio(uuid, text, int, text, text, int, jsonb) from public;
grant execute on function student_audio(uuid, text, int, text, text, int, jsonb) to anon, authenticated;
