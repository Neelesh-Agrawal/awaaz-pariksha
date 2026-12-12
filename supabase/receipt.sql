-- Signed receipts. Applied as migration "receipt".
-- At submit the server signs a receipt: who, which test, when, how many events, and the last
-- hash of the sealed log. The signature is an HMAC-SHA256 with a secret that only the database
-- knows (no user, teacher or student can read it). Anyone can check a receipt with
-- verify_receipt(): if a single character of it was changed, it fails.

create table if not exists server_secrets (name text primary key, value text not null);
alter table server_secrets enable row level security;            -- no policies: nobody reads it
revoke all on server_secrets from anon, authenticated, public;
insert into server_secrets(name, value)
  values ('receipt_key', encode(extensions.gen_random_bytes(32), 'hex'))
  on conflict (name) do nothing;

create or replace function receipt_sign(payload jsonb) returns text
language sql stable security definer set search_path = public, extensions as $$
  select encode(hmac(payload::text, (select value from server_secrets where name = 'receipt_key'), 'sha256'), 'hex');
$$;
revoke execute on function receipt_sign(jsonb) from public, anon, authenticated;

create or replace function make_receipt(a attempts) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t tests; s students; payload jsonb; n int;
begin
  select * into t from tests where id = a.test_id;
  select * into s from students where id = a.student_id;
  select count(*) into n from events where attempt_id = a.id;
  payload := jsonb_build_object(
    'v', 1,
    'attempt', a.id,
    'test', t.title,
    'code', t.code,
    'student', s.name,
    'roll', s.roll,
    'submitted_at', to_char(a.submitted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'events', n,
    'head_hash', a.head_hash,
    'seal', upper(left(a.head_hash, 8))
  );
  return payload || jsonb_build_object('sig', receipt_sign(payload));
end $$;
revoke execute on function make_receipt(attempts) from public, anon, authenticated;

/** true when the receipt was signed by this server and not changed since. */
create or replace function verify_receipt(receipt jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(receipt ? 'sig' and receipt ->> 'sig' = receipt_sign(receipt - 'sig'), false);
$$;
revoke execute on function verify_receipt(jsonb) from public;
grant execute on function verify_receipt(jsonb) to anon, authenticated;

create or replace function student_submit(attempt_id uuid, token text, data jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a attempts; e events; r jsonb;
begin
  a := student_check(attempt_id, token);
  if a.submitted_at is not null then
    return jsonb_build_object('head_hash', a.head_hash, 'seal', upper(substr(a.head_hash, 1, 8)), 'already', true, 'receipt', a.receipt);
  end if;
  insert into events(attempt_id, seq, kind, data, prev_hash, hash) values (a.id, 0, 'submit', coalesce(data, '{}'::jsonb), '', '') returning * into e;
  update attempts set submitted_at = now(), head_hash = e.hash where id = a.id returning * into a;
  r := make_receipt(a);
  update attempts set receipt = r where id = a.id;
  return jsonb_build_object('head_hash', e.hash, 'seal', upper(substr(e.hash, 1, 8)), 'submitted_at', a.submitted_at, 'receipt', r);
end $$;
grant execute on function student_submit(uuid, text, jsonb) to anon, authenticated;
