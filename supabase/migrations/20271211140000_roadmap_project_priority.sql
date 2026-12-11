-- Each project's priority (11 Dec), as in Linear: urgent, high, medium, low.
-- Null is "No priority". Additive only.

alter table public.roadmap_projects
  add column if not exists priority text;

alter table public.roadmap_projects drop constraint if exists roadmap_projects_priority_check;
alter table public.roadmap_projects
  add constraint roadmap_projects_priority_check
  check (priority is null or priority in ('urgent', 'high', 'medium', 'low'));

-- Zander, 11 Dec: Launch Coaches is urgent.
update public.roadmap_projects set priority = 'urgent'
  where name = 'Launch Coaches' and priority is null;
