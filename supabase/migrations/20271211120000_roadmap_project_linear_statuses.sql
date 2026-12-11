-- Project statuses as in Linear (11 Dec): Backlog, Planned, In Progress,
-- Completed, Canceled. The stored values now, next and done stay (shown as
-- In Progress, Planned and Completed); backlog and canceled are new. Old
-- Later and Parked projects go to Backlog. Additive only.

alter table public.roadmap_projects drop constraint if exists roadmap_projects_stage_check;
alter table public.roadmap_projects
  add constraint roadmap_projects_stage_check
  check (stage in ('backlog', 'next', 'now', 'done', 'canceled', 'later', 'parked'));

update public.roadmap_projects set stage = 'backlog', updated_at = now()
  where stage in ('later', 'parked');
