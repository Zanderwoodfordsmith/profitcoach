-- A coach note can have replies under it (one level). Deleting a note takes its replies too.
alter table public.coach_internal_notes
  add column if not exists parent_id uuid references public.coach_internal_notes(id) on delete cascade;

create index if not exists coach_internal_notes_parent_idx
  on public.coach_internal_notes (parent_id);

notify pgrst, 'reload schema';
