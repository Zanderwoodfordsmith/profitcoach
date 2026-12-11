-- Planner V2 (11 Dec): a job planned for a day can also have a start time and
-- a length, so it sits on the calendar's hour grid (after Stryv's planner).
-- planned_time is the local (UK) time of day; no time = "any time that day".
alter table public.roadmap_jobs
  add column if not exists planned_time time,
  add column if not exists planned_minutes integer
    check (planned_minutes is null or planned_minutes between 5 and 720);
