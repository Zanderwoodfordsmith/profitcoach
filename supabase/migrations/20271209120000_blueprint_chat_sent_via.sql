-- Blueprint page chat (9 Dec): BCA's message can also go by email and on
-- WhatsApp, like a Support reply, and each message shows how it went out.
-- Additive only.

alter table public.practice_section_comments
  add column if not exists via_email boolean not null default false,
  add column if not exists via_whatsapp boolean not null default false,
  add column if not exists whatsapp_with text;

comment on column public.practice_section_comments.via_email is
  'The coach was also emailed this message.';
comment on column public.practice_section_comments.via_whatsapp is
  'The message also went to the coach on WhatsApp.';
comment on column public.practice_section_comments.whatsapp_with is
  'Whose BCA phone the WhatsApp went from (first name).';

alter table public.practice_scheduled_comments
  add column if not exists whatsapp_notify boolean not null default false;
