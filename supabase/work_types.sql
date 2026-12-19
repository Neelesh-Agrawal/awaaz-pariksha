-- Work types: a paper is a test, homework, an assessment or a practice paper. Applied as migration "work_types".
-- Homework and assessments can have a due date. Practice papers are also marked practice = true.
alter table tests add column if not exists kind text not null default 'test' check (kind in ('test', 'homework', 'assessment', 'practice'));
alter table tests add column if not exists due_at date;
