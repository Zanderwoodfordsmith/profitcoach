-- A campaign can count back from a date, such as a webinar (24 Dec). The coach
-- sets the date once; waits marked "before the date" (step config
-- before_event) end that long before it. Moving the date moves everyone still
-- waiting. Additive only.

alter table public.linkedin_campaigns
  add column if not exists event_at timestamptz;

create index if not exists linkedin_campaigns_event_at_idx
  on public.linkedin_campaigns (event_at)
  where event_at is not null;
