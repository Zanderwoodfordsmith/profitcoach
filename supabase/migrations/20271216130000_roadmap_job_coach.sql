-- Roadmap jobs (16 Dec): the coach a job is about, picked in New job (J).
-- Additive only. A removed coach leaves the job, just without the coach.

alter table public.roadmap_jobs
  add column if not exists coach_id uuid references public.profiles(id) on delete set null;

create index if not exists roadmap_jobs_coach_id_idx
  on public.roadmap_jobs (coach_id)
  where coach_id is not null;
