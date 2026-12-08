-- Ava spots what BCA promised in a Support chat and suggests it as a task
-- (7 Dec 2026). Nothing becomes a task until BCA presses Add.
alter table public.support_tasks
  add column if not exists state text not null default 'added'
    check (state in ('suggested', 'added', 'dismissed')),
  -- The message the promise was made in.
  add column if not exists quote text,
  add column if not exists said_by uuid references public.profiles (id) on delete set null,
  add column if not exists said_at timestamptz;

-- How far Ava has read each coach's chats for promises. Service key only.
create table if not exists public.support_promise_checks (
  coach_id uuid primary key references public.profiles (id) on delete cascade,
  checked_to timestamptz,
  claimed_at timestamptz
);
alter table public.support_promise_checks enable row level security;

-- A suggestion appears on an open chat without a reload.
do $$
begin
  alter publication supabase_realtime add table public.support_tasks;
exception
  when duplicate_object then null;
end $$;
