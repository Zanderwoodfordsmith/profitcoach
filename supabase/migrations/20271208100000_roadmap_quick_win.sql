-- Roadmap: a quick win is a job Claude can build and check in under 15 minutes,
-- with nothing waiting on Zander first. Shown as a small green timer on the card.
alter table public.roadmap_jobs
  add column if not exists quick_win boolean not null default false;
