-- Launch Jobs board (job 172): what Ava is working on right now, so a card sits
-- in Working while she's on it and comes back by itself. BCA only.
create table if not exists public.launch_job_runs (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null,
  job_key text not null,
  label text not null default '',
  started_by uuid,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error text
);

-- One run at a time on a job, so two replies can't write over each other.
create unique index if not exists launch_job_runs_one_open
  on public.launch_job_runs (coach_id, job_key)
  where finished_at is null;

create index if not exists launch_job_runs_recent_idx
  on public.launch_job_runs (started_at desc);

alter table public.launch_job_runs enable row level security;
revoke all on public.launch_job_runs from anon, authenticated;
grant all on public.launch_job_runs to service_role;
