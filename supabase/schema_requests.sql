-- Requests read from the TTC mailbox (timetable2026@juitsolan.in). Run once in Supabase → SQL editor.
-- Creates the table for the original site and for the /2026 copy; existing tables are untouched.
create table if not exists requests (
  id bigserial primary key,
  message_id text not null unique,
  thread_key text not null,
  direction text not null,          -- in | out
  from_email text not null,
  from_name text,
  to_emails text,
  faculty_id text,
  subject text,
  received_at timestamptz not null,
  body text,
  status text not null default 'pending',  -- pending | done | dismissed | reply
  done_at timestamptz,
  done_note text,
  done_version_id bigint,
  tags jsonb not null default '[]',
  mailbox text,
  uid bigint
);
create index if not exists requests_received_idx on requests(received_at desc);
create index if not exists requests_thread_idx on requests(thread_key);
alter table requests enable row level security;

-- Requests read from the TTC mailbox (timetable2026@juitsolan.in). Run once in Supabase → SQL editor.
-- (copy) the table for the original site and for the /2026 copy; existing tables are untouched.
create table if not exists requests_2026 (
  id bigserial primary key,
  message_id text not null unique,
  thread_key text not null,
  direction text not null,          -- in | out
  from_email text not null,
  from_name text,
  to_emails text,
  faculty_id text,
  subject text,
  received_at timestamptz not null,
  body text,
  status text not null default 'pending',  -- pending | done | dismissed | reply
  done_at timestamptz,
  done_note text,
  done_version_id bigint,
  tags jsonb not null default '[]',
  mailbox text,
  uid bigint
);
create index if not exists requests_2026_received_idx on requests_2026(received_at desc);
create index if not exists requests_2026_thread_idx on requests_2026(thread_key);
alter table requests_2026 enable row level security;
