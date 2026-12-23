-- Job 474: Find Leads company search. One row per A-Leads company for all of
-- BCA, like aleads_people. Search pages for companies are cached in
-- aleads_search_pages under their own hash, holding company ids.

create table if not exists public.aleads_companies (
  company_id bigint primary key,
  name text,
  domain text,
  website text,
  linkedin_url text,
  industry text,
  size_range text,
  mapped_size integer,
  headcount integer,
  hq_address text,
  keywords text[] not null default '{}',
  description text,
  raw jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists aleads_companies_domain_idx on public.aleads_companies (domain);

alter table public.aleads_companies enable row level security;

notify pgrst, 'reload schema';
