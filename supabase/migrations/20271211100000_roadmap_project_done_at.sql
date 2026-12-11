-- When a project was marked Done (11 Dec), so the Projects list can show
-- closed projects from the past week, month, 3 months or 12 months.
-- Set when a project moves to Done, cleared when it moves back. Additive only.

alter table public.roadmap_projects
  add column if not exists done_at timestamptz;

-- Projects already Done: their last change is the best guess.
update public.roadmap_projects
  set done_at = updated_at
  where stage = 'done' and done_at is null;
