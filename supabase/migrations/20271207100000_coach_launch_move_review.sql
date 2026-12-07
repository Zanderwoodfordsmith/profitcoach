-- Launch view groups use the Blueprint statuses (7 Dec 2026): Coach review joins Needs coach. Only widens what's allowed.
begin;
alter table public.coaches drop constraint if exists coaches_launch_move_check;
alter table public.coaches
  add constraint coaches_launch_move_check check (launch_move in ('ours', 'coach', 'review', 'later'));
commit;
