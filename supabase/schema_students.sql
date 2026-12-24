-- Student lists by batch, uploaded by the TTC from the admin page. Run once in Supabase → SQL editor.
-- One table for the whole site (both the original and the /2026 copy read it).
create table if not exists students (
  id bigserial primary key,
  year text not null,
  batch text not null,
  enrollment text not null,
  name text,
  email text,
  uploaded_at timestamptz not null default now()
);
create index if not exists students_batch_idx on students(batch);
alter table students enable row level security;
