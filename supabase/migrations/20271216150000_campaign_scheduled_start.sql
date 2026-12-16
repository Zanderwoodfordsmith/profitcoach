-- Scheduled campaign start (16 Dec). A coach sets a day and time in a
-- campaign's Settings; the campaign stays Off with a yellow "Scheduled for"
-- pill, and the 5-minute send run turns it On when the time comes. Turning it
-- On (or archiving it) clears the time. Additive only.

alter table public.linkedin_campaigns
  add column if not exists scheduled_start_at timestamptz;

create index if not exists linkedin_campaigns_scheduled_start_at_idx
  on public.linkedin_campaigns (scheduled_start_at)
  where scheduled_start_at is not null;
