-- Ava closes WhatsApp chats where the coach was only sharing (21 Dec):
-- jokes, videos, links (John McCarthy to Pam). A new coach message reopens
-- the chat as before (support_ticket_status_on_reply), then Ava reads it.
--
-- ava_thanks_check gets 'shared': Ava read it as only sharing, chat Done.
-- ava_closed_reason on a chat: why Ava marked it Done, for the note under it.
--   'thanks' = the coach only said thanks; 'sharing' = only sharing.
--   Older Ava closes have none and read as thanks.

alter table public.community_feedback_replies
  drop constraint if exists community_feedback_replies_ava_thanks_check_check;
alter table public.community_feedback_replies
  add constraint community_feedback_replies_ava_thanks_check_check
  check (ava_thanks_check is null or ava_thanks_check in ('closed', 'kept', 'shared'));

alter table public.community_feedback_reports
  add column if not exists ava_closed_reason text;

alter table public.community_feedback_reports
  drop constraint if exists community_feedback_reports_ava_closed_reason_check;
alter table public.community_feedback_reports
  add constraint community_feedback_reports_ava_closed_reason_check
  check (ava_closed_reason is null or ava_closed_reason in ('thanks', 'sharing'));
