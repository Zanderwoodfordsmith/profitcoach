-- The three launch calls per coach (Kick-off, Launch, Check-in; job 174, 9 Dec):
-- held, partly held or booked, on which day, with a link to the recording or
-- Pam's notes. Shown as the Calls columns on Admin → Coaches → Launch. BCA sets
-- them by hand. Additive only.

create table if not exists public.coach_launch_calls (
  coach_id uuid not null references public.profiles (id) on delete cascade,
  call text not null check (call in ('kickoff', 'launch', 'check-in')),
  state text not null check (state in ('held', 'partly', 'booked')),
  -- The day it was held, or the day it's booked for.
  held_on date,
  -- The Zoom recording (its page has the transcript) or their Sources tab.
  link text,
  note text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  primary key (coach_id, call)
);

alter table public.coach_launch_calls enable row level security;

drop policy if exists "Admins manage launch calls"
  on public.coach_launch_calls;
create policy "Admins manage launch calls"
  on public.coach_launch_calls
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );
