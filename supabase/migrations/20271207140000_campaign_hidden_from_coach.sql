-- A campaign Ava wrote for a coach being launched stays out of the coach's
-- sight until BCA has read it and pressed Good (one copy of the words, 7 Dec).
alter table public.linkedin_campaigns
  add column if not exists hidden_from_coach boolean not null default false;

comment on column public.linkedin_campaigns.hidden_from_coach is
  'BCA is still checking it: only admins see it, and it cannot be switched on.';
