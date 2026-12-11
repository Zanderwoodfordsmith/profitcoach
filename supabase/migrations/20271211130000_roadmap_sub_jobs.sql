-- Sub jobs (11 Dec): a job can sit under another job, like Linear's sub-issues.
-- Added from the Sub jobs panel on a job's page; they're ordinary jobs on the
-- board too. Deleting the parent leaves them as plain jobs. Additive only.

alter table public.roadmap_jobs
  add column if not exists parent_id uuid references public.roadmap_jobs (id) on delete set null;

create index if not exists roadmap_jobs_parent_idx on public.roadmap_jobs (parent_id) where parent_id is not null;
