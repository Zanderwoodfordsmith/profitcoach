-- The first time a coach finishes About You (7 Dec 2026): they go on the launch
-- list and BCA gets one Support alert. Kept so editing an answer later can't
-- set it off again. Additive only.
alter table public.coach_getting_live
  add column if not exists about_you_done_at timestamptz;
