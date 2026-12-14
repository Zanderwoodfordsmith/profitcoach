-- Posts feed on the Connected owners dashboard (job 418), 14 Dec 2026. Additive only.
-- The feed keeps owners' posts beside the VIPs' ones, with Ava's comment ready to edit.

alter table public.coach_vip_posts
  add column if not exists from_vip boolean not null default true,
  add column if not exists suggested_comment text;

comment on column public.coach_vip_posts.from_vip is
  'False when the person was not tagged VIP when their post was read. Today only shows VIPs.';
comment on column public.coach_vip_posts.suggested_comment is
  'Ava''s suggested comment, written once and reused.';
