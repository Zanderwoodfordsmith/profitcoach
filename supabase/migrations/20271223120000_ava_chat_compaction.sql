-- Ava's long chats (23 Dec): once a chat gets long, Ava works from a summary of
-- the older part plus the latest messages, so each reply stops costing more than
-- the last. The full chat stays in api_messages. This holds the summary and how
-- many messages it covers. Additive only.

alter table public.ai_agent_chats
  add column if not exists compaction jsonb;
