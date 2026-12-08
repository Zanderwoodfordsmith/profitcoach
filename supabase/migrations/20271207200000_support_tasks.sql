-- Tasks on Support chats (7 Dec 2026): something BCA said it would do, with a
-- day. Pinned to the chat until ticked; on the day the chat goes to the top of
-- the inbox, even if it's Done. Staff only, never shown to coaches.
create table if not exists public.support_tasks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  report_id uuid not null references public.community_feedback_reports (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(trim(body)) between 1 and 500),
  due_on date not null,
  done_at timestamptz,
  done_by uuid references public.profiles (id) on delete set null
);

create index if not exists support_tasks_open_idx
  on public.support_tasks (report_id, due_on) where done_at is null;

alter table public.support_tasks enable row level security;
drop policy if exists "Admins manage support tasks" on public.support_tasks;
create policy "Admins manage support tasks"
  on public.support_tasks
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
