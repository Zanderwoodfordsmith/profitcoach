-- Contacts list tabs (job 455): one order for saved views and import lists together,
-- so a smart list can sit between import lists. Empty = views first, then lists.
alter table public.prospect_table_view_preferences
  add column if not exists tab_order text[] not null default '{}';
