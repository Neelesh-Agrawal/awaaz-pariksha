-- Question bank: past papers (PYQs) a school uploads, kept apart from its own tests.
-- Applied as migration "bank_papers". Questions from the school's own papers are read from tests.
create table if not exists bank_papers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools on delete cascade default my_school(),
  title text not null default '' check (length(title) <= 200),
  subject text not null default '' check (length(subject) <= 80),
  grade text not null default '' check (length(grade) <= 40),   -- e.g. "Class 10"
  board text not null default '' check (length(board) <= 40),
  year int check (year is null or year between 1990 and 2100),
  questions jsonb not null default '[]',                          -- same shape as tests.questions
  created_at timestamptz not null default now()
);
alter table bank_papers enable row level security;
drop policy if exists "school bank" on bank_papers;
create policy "school bank" on bank_papers for all using (school_id = my_school()) with check (school_id = my_school());
revoke all on bank_papers from anon;
grant select, insert, update, delete on bank_papers to authenticated;
