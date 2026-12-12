-- Internal notes can hold a voice note, and can also go to the person
-- mentioned on WhatsApp or by email. The two lists hold first names, for the note card.
alter table public.support_ticket_internal_notes
  add column if not exists media jsonb,
  add column if not exists whatsapp_to text[] not null default '{}',
  add column if not exists emailed_to text[] not null default '{}';
