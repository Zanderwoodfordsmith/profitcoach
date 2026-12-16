-- Ava's notes to BCA (her hand_to_bca tool) are staff-only Support notes on the
-- coach's Blueprint chat, not page messages the coach can see (16 Dec).
-- section_key says which Blueprint section the note is about.

alter table public.support_ticket_internal_notes
  add column if not exists as_ava boolean not null default false,
  add column if not exists section_key text;
