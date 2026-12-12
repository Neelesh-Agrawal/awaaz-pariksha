-- "Book a pilot" requests from the website. Applied as migration "pilot_requests".
-- Anyone can send one; nobody can read them through the app (read them in the Supabase dashboard).
create table if not exists pilot_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  role text not null default '' check (length(role) <= 80),
  school text not null check (length(school) between 1 and 200),
  city text not null default '' check (length(city) <= 80),
  contact text not null check (length(contact) between 3 and 120),
  students int check (students is null or students between 0 and 100000),
  note text not null default '' check (length(note) <= 1000),
  created_at timestamptz not null default now()
);
alter table pilot_requests enable row level security;
revoke all on pilot_requests from anon, authenticated;
grant insert (name, role, school, city, contact, students, note) on pilot_requests to anon, authenticated;
drop policy if exists "anyone can ask for a pilot" on pilot_requests;
create policy "anyone can ask for a pilot" on pilot_requests for insert to anon, authenticated with check (true);
