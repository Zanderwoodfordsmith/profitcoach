-- Launch Jobs (job 172): which card Ava is on, when two cards share a page
-- (Connect campaign and Existing connections), so only that one shows Working.
alter table public.launch_job_runs add column if not exists job_id text;

drop index if exists public.launch_job_runs_one_open;
create unique index if not exists launch_job_runs_one_open
  on public.launch_job_runs (coach_id, job_key, coalesce(job_id, ''))
  where finished_at is null;
