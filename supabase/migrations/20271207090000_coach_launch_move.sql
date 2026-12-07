-- Launch view: whose move it is for a coach, and the day it comes back to us (7 Dec 2026). Admin only.
-- Null sorts itself: Sending once their Connect campaign is on with people in it, otherwise Our move.
alter table public.coaches
  add column if not exists launch_move text check (launch_move in ('ours', 'coach', 'later')),
  add column if not exists launch_check_on date;
