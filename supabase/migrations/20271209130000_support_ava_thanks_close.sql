-- Ava closes chats where the coach only says thanks (job 364, 9 Dec).
-- After a BCA answer, a coach reply that is only a thank-you gets 👍 and the
-- chat goes to Done. A new coach message reopens it as before
-- (support_ticket_status_on_reply).
--
-- ava_thanks_check on a reply: Ava's read of it, so she reads each one once.
--   'closed' = only thanks, chat marked Done; 'kept' = left open.
-- ava_closed_at on a chat: when Ava marked it Done; cleared when BCA changes
-- the status by hand. Shows "Ava marked this Done" on the ticket.

alter table public.community_feedback_replies
  add column if not exists ava_thanks_check text;

alter table public.community_feedback_replies
  drop constraint if exists community_feedback_replies_ava_thanks_check_check;
alter table public.community_feedback_replies
  add constraint community_feedback_replies_ava_thanks_check_check
  check (ava_thanks_check is null or ava_thanks_check in ('closed', 'kept'));

alter table public.community_feedback_reports
  add column if not exists ava_closed_at timestamptz;
