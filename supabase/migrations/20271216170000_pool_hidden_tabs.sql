-- Contacts list tabs a coach has hidden (job 455). Saved-view ids and import-list ids;
-- hidden tabs only show in the More menu.
alter table public.prospect_table_view_preferences
  add column if not exists hidden_tab_ids text[] not null default '{}';
