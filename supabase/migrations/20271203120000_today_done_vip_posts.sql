-- Today list (job 329), 3 Dec 2026. Additive only.

-- 1. "Done" next to Reply: no reply needed. The person leaves Today but stays in
--    Conversations, and comes back when they write again (last_message_at moves on).
alter table public.messaging_conversations
  add column if not exists today_done_at timestamptz;

-- 2. Comments on the coach's own posts: what they said and where.
alter table public.coach_intent_signals
  add column if not exists comment_text text,
  add column if not exists post_url text;

-- 3. VIPs' recent LinkedIn posts, checked about 15 VIPs a day and kept here.
--    Likes and comments go out only when the coach presses the button.
create table if not exists public.coach_vip_posts (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  person_name text,
  person_headline text,
  person_url text,
  avatar_url text,
  post_id text not null,
  social_id text,
  post_text text,
  post_url text,
  posted_at timestamptz,
  fetched_at timestamptz not null default now(),
  liked_at timestamptz,
  commented_at timestamptz,
  comment_text text,
  done_at timestamptz,
  unique (coach_id, post_id)
);

create index if not exists coach_vip_posts_coach_idx
  on public.coach_vip_posts (coach_id, posted_at desc);

alter table public.coach_vip_posts enable row level security;
revoke all on public.coach_vip_posts from anon, authenticated;
grant all on public.coach_vip_posts to service_role;

-- Which VIPs were looked at, so each day checks the next batch.
alter table public.coach_lead_list_items
  add column if not exists vip_posts_checked_at timestamptz;
