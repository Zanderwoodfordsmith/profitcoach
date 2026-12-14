-- BCA's own notes on a coach, a feed on Admin -> Coaches -> a coach.
-- Admins only: the coach can never read them, so they have their own table.

create table if not exists public.coach_internal_notes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  coach_id uuid not null references public.profiles(id) on delete cascade,
  -- No cascade: a note outlives the admin who wrote it (as on support notes).
  created_by uuid not null references public.profiles(id),
  body text not null,
  media jsonb,
  constraint coach_internal_notes_body_nonempty check (char_length(trim(body)) > 0),
  constraint coach_internal_notes_body_max check (char_length(body) <= 10000)
);

create index if not exists coach_internal_notes_coach_created_idx
  on public.coach_internal_notes (coach_id, created_at);

alter table public.coach_internal_notes enable row level security;

drop policy if exists "Admins read coach internal notes" on public.coach_internal_notes;
create policy "Admins read coach internal notes"
  on public.coach_internal_notes for select to authenticated
  using (public.is_admin());

drop policy if exists "Admins insert coach internal notes" on public.coach_internal_notes;
create policy "Admins insert coach internal notes"
  on public.coach_internal_notes for insert to authenticated
  with check (public.is_admin() and created_by = auth.uid());

drop policy if exists "Admins update coach internal notes" on public.coach_internal_notes;
create policy "Admins update coach internal notes"
  on public.coach_internal_notes for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins delete coach internal notes" on public.coach_internal_notes;
create policy "Admins delete coach internal notes"
  on public.coach_internal_notes for delete to authenticated
  using (public.is_admin());
