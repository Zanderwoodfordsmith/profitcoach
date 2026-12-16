-- Support tasks become jobs (16 Dec, job 437). A job made on a Support chat
-- (its Job button, or J with the chat open) links to that chat: it's pinned
-- above the chat until it's done, and its day brings the chat up under Follow
-- up. support_tasks keeps only Ava's suggestions. Additive only.

alter table public.roadmap_jobs
  add column if not exists support_ticket_id uuid
    references public.community_feedback_reports(id) on delete set null;

create index if not exists roadmap_jobs_support_ticket_id_idx
  on public.roadmap_jobs (support_ticket_id)
  where support_ticket_id is not null;
