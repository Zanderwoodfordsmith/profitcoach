-- Today list (job 329): how many minutes a day the coach has for outreach.
-- Null means not asked yet; the Today list then plans for 30.
alter table public.coaches
  add column if not exists daily_outreach_minutes smallint;

comment on column public.coaches.daily_outreach_minutes is
  'Minutes a day the coach has for outreach (Today list fits its plan to this). Null = not set, plan for 30.';
