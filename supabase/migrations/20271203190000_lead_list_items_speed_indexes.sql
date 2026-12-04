-- 3 Dec: the database slowed for everyone. These lead list lookups were reading
-- most of the table each time. Applied by hand on production with
-- CREATE INDEX CONCURRENTLY; IF NOT EXISTS keeps this file a no-op there.

-- Ava's per-minute fit tick: the oldest new people with no label yet, across coaches.
create index if not exists coach_lead_list_items_fit_queue_idx
  on public.coach_lead_list_items (created_at, coach_id)
  where fit is null and fit_by is null and linkedin_url is not null;

-- Saving a fit label: one person (identity) within one coach.
create index if not exists coach_lead_list_items_coach_identity_idx
  on public.coach_lead_list_items (coach_id, identity_key);

-- A list's people, newest first (Lead Lists pages).
create index if not exists coach_lead_list_items_list_created_idx
  on public.coach_lead_list_items (list_id, created_at desc, id);

-- Tagged people per coach (admin coaches board: VIP and Referral counts).
create index if not exists coach_lead_list_items_coach_tagged_idx
  on public.coach_lead_list_items (coach_id)
  include (identity_key, tags)
  where tags <> '{}'::text[];

-- Email lookups inside a list (messaging: is this sender a known lead?), case ignored.
create index if not exists coach_lead_list_items_email_trgm_idx
  on public.coach_lead_list_items using gin (email gin_trgm_ops)
  where email is not null;
