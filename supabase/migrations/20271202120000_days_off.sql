-- Days off: no LinkedIn sending / no bookable times on these dates.
-- "MM-DD" repeats every year, "YYYY-MM-DD" is one date.
-- Every coach starts with 24, 25, 31 Dec and 1 Jan; they can remove them.

alter table public.linkedin_outreach_accounts
  add column if not exists days_off jsonb not null
    default '["12-24","12-25","12-31","01-01"]'::jsonb;

alter table public.coach_booking_settings
  add column if not exists days_off jsonb not null
    default '["12-24","12-25","12-31","01-01"]'::jsonb;
