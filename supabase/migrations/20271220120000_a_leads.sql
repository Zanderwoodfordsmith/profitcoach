-- Job 474: Find Leads. Coaches search A-Leads from Contacts, get verified
-- emails (and phones on request) and add people to their lists.
--
-- aleads_people: one row per A-Leads person for all of BCA, with the date
-- each email and phone was checked, so a second lookup comes from here.
-- aleads_search_pages: recent search pages, so the same search is instant.
-- aleads_usage: every lookup, with the credits it counts against the coach
-- (5,000 a week, 10,000 a month) and what A-Leads really charged BCA.
-- All three are written by the server with the service role.

create table if not exists public.aleads_people (
  document_id text primary key,
  member_id bigint,
  full_name text,
  first_name text,
  last_name text,
  job_title text,
  linkedin_url text,
  linkedin_username text,
  location text,
  country text,
  company_name text,
  company_domain text,
  company_website text,
  company_linkedin_url text,
  company_size text,
  company_id bigint,
  industry text,
  phone_available boolean,
  -- verified | catch_all | unsure | not_found (null = never asked)
  email text,
  email_status text check (email_status in ('verified', 'catch_all', 'unsure', 'not_found')),
  email_checked_at timestamptz,
  phone text,
  phone_checked_at timestamptz,
  raw jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists aleads_people_linkedin_idx on public.aleads_people (linkedin_url);
create index if not exists aleads_people_email_idx on public.aleads_people (email) where email is not null;

alter table public.aleads_people enable row level security;

create table if not exists public.aleads_search_pages (
  filters_hash text not null,
  page integer not null,
  document_ids text[] not null default '{}',
  total integer not null default 0,
  viewable integer not null default 0,
  fetched_at timestamptz not null default now(),
  primary key (filters_hash, page)
);

alter table public.aleads_search_pages enable row level security;

create table if not exists public.aleads_usage (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  coach_id uuid references public.profiles (id) on delete set null,
  -- An admin acting for the coach, or the coach themselves.
  actor_user_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('search', 'email', 'phone')),
  document_id text,
  found boolean not null default false,
  -- Counted against the coach's week and month.
  coach_credits integer not null default 0,
  -- What A-Leads charged BCA (0 when it came from aleads_people).
  aleads_credits integer not null default 0,
  -- True when this lookup called A-Leads (their limit: 600 an hour, 6,000 a day).
  aleads_called boolean not null default false
);

create index if not exists aleads_usage_coach_created_idx
  on public.aleads_usage (coach_id, created_at desc);
create index if not exists aleads_usage_coach_doc_idx
  on public.aleads_usage (coach_id, document_id)
  where document_id is not null;
create index if not exists aleads_usage_created_idx
  on public.aleads_usage (created_at desc);

alter table public.aleads_usage enable row level security;

drop policy if exists "aleads_usage_admin_read" on public.aleads_usage;
create policy "aleads_usage_admin_read" on public.aleads_usage
  for select
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- One call for the allowance check: the coach's credits this week and month,
-- BCA's A-Leads credits this month, and calls to A-Leads in the last hour and day.
create or replace function public.aleads_usage_totals(
  p_coach_id uuid,
  p_week_start timestamptz,
  p_month_start timestamptz
)
returns table (
  coach_week integer,
  coach_month integer,
  bca_month integer,
  calls_last_hour integer,
  calls_last_day integer
)
language sql
stable
set search_path = public
as $$
  select
    coalesce(sum(coach_credits) filter (where coach_id = p_coach_id and created_at >= p_week_start), 0)::integer,
    coalesce(sum(coach_credits) filter (where coach_id = p_coach_id and created_at >= p_month_start), 0)::integer,
    coalesce(sum(aleads_credits) filter (where created_at >= date_trunc('month', now())), 0)::integer,
    (count(*) filter (where aleads_called and created_at >= now() - interval '1 hour'))::integer,
    (count(*) filter (where aleads_called and created_at >= now() - interval '1 day'))::integer
  from public.aleads_usage
  where created_at >= least(p_week_start, p_month_start, date_trunc('month', now()), now() - interval '1 day');
$$;

revoke all on function public.aleads_usage_totals(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.aleads_usage_totals(uuid, timestamptz, timestamptz) to service_role;

-- People added from A-Leads keep their own source on Contacts.
alter table public.coach_lead_list_items
  drop constraint if exists coach_lead_list_items_source_check;

alter table public.coach_lead_list_items
  add constraint coach_lead_list_items_source_check
  check (
    source in (
      'lead_finder',
      'connections',
      'sales_nav_csv',
      'sales_nav',
      'manual',
      'search',
      'google_maps',
      'google_search',
      'a_leads'
    )
  );

alter table public.coach_lead_lists
  drop constraint if exists coach_lead_lists_source_check;

alter table public.coach_lead_lists
  add constraint coach_lead_lists_source_check
  check (
    source in (
      'lead_finder',
      'connections',
      'sales_nav_csv',
      'sales_nav',
      'mixed',
      'manual',
      'search',
      'google_maps',
      'google_search',
      'a_leads'
    )
  );

notify pgrst, 'reload schema';
