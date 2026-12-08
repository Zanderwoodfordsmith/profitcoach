-- A campaign BCA added shows a New pill until the coach opens it (8 Dec),
-- the same as lists BCA brings in.
alter table public.linkedin_campaigns
  add column if not exists bca_new boolean not null default false;

comment on column public.linkedin_campaigns.bca_new is
  'BCA added it and the coach has not opened it yet: shows New in their campaigns.';
