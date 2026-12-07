-- Unsubscribe from a coach's automatic emails (SUP-0754). One row per coach and
-- address, made when the first automatic email goes out. The token is the private
-- link in that email. Kept by address, so adding the person again can't restart them.
create table if not exists public.email_preferences (
  token uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles (id) on delete cascade,
  email text not null check (email = lower(email)),
  -- What they said no to: 'scorecard', 'other' (EMAIL_TOPICS in src/lib/email/emailPreferences.ts).
  opted_out text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (coach_id, email)
);

alter table public.email_preferences enable row level security;
revoke all on public.email_preferences from anon, authenticated;
grant all on public.email_preferences to service_role;
