-- One Support chat per BCA phone and coach (7 Dec 2026): a coach talking to
-- both Zander and Pam on WhatsApp has two chats, each with its own status.
-- Set on source = 'whatsapp' chats only: whose phone the chat is on.
alter table public.community_feedback_reports
  add column if not exists whatsapp_admin_id uuid references public.profiles (id) on delete set null;

create index if not exists community_feedback_reports_whatsapp_admin_idx
  on public.community_feedback_reports (created_by, whatsapp_admin_id)
  where source = 'whatsapp';
