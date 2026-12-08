-- A message BCA sent to lots of coaches at once (7 Dec 2026). Support shows it
-- as one folded line, and it never counts as the chat's latest message.
alter table public.community_feedback_replies
  add column if not exists broadcast boolean not null default false;
alter table public.community_feedback_reports
  add column if not exists opening_broadcast boolean not null default false;
