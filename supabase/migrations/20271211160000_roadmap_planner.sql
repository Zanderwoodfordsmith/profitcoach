-- Planner, owners, repeating jobs and the Operations area (11 Dec). Additive only.

-- Who a job is for: one name from the team list in the app (Zander, Pam, Jesse,
-- Jay, Alex, Jan Christian). A name, not a login: Delta IQ share one login.
alter table public.roadmap_jobs add column if not exists assignee text;

-- The day a job is planned for (the Planner's day columns).
alter table public.roadmap_jobs add column if not exists planned_on date;

-- A repeating job: { "freq": "daily" | "weekdays" | "weekly" | "monthly",
-- "days": [0-6] (weekly, 0 = Sunday), "from": "YYYY-MM-DD" }. One job, ticked
-- once per day it comes round (roadmap_job_ticks); null = does not repeat.
alter table public.roadmap_jobs add column if not exists recurrence jsonb;

create index if not exists roadmap_jobs_assignee_idx on public.roadmap_jobs (assignee);
create index if not exists roadmap_jobs_planned_on_idx on public.roadmap_jobs (planned_on);

create table if not exists public.roadmap_job_ticks (
  job_id uuid not null references public.roadmap_jobs(id) on delete cascade,
  on_date date not null,
  done_at timestamptz not null default now(),
  primary key (job_id, on_date)
);
alter table public.roadmap_job_ticks enable row level security;
-- No policies: only the service role (the admin API) reads and writes it.

-- Operations: running the business (payments, legal, team, admin).
alter table public.roadmap_projects drop constraint if exists roadmap_projects_department_check;
alter table public.roadmap_projects
  add constraint roadmap_projects_department_check
  check (department is null or department in ('Acquisition', 'Product', 'Client Success', 'Operations', 'Personal'));

alter table public.roadmap_areas drop constraint if exists roadmap_areas_name_check;
alter table public.roadmap_areas
  add constraint roadmap_areas_name_check
  check (name in ('Acquisition', 'Product', 'Client Success', 'Operations', 'Personal'));
insert into public.roadmap_areas (name) values ('Operations') on conflict (name) do nothing;
