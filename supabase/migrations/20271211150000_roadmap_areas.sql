-- Each area's own page (11 Dec): Acquisition, Product, Client Success and
-- Personal get a write-up (direction, milestones, notes), like a project's.
-- Personal stays Zander's alone (the admin API leaves it out for others).
-- Additive only.

create table if not exists public.roadmap_areas (
  name text primary key check (name in ('Acquisition', 'Product', 'Client Success', 'Personal')),
  brief text,
  updated_at timestamptz not null default now()
);

alter table public.roadmap_areas enable row level security;
-- No policies: only the service role (the admin API) reads and writes it.

insert into public.roadmap_areas (name) values
  ('Acquisition'), ('Product'), ('Client Success'), ('Personal')
on conflict (name) do nothing;
