-- Prospects and Pool: a small icon after a person's name when they are a
-- LinkedIn connection of another BCA coach, with when that coach last
-- messaged them and whether they replied (from the synced LinkedIn chats).
-- Additive only.

create index if not exists coach_network_connections_slug_lower_idx
  on public.coach_network_connections (lower(public_identifier));

create or replace function public.other_coach_contacts(
  p_coach_id uuid,
  p_slugs text[]
)
returns table (
  slug text,
  coach_id uuid,
  connected_at timestamptz,
  last_message_at timestamptz,
  replied boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with s as (
    select distinct lower(btrim(x)) as slug
    from unnest(p_slugs) as x
    where coalesce(btrim(x), '') <> ''
  ),
  c as (
    select s.slug, n.coach_id, n.connected_at, n.member_id
    from s
    join public.coach_network_connections n
      on lower(n.public_identifier) = s.slug
    where n.coach_id <> p_coach_id
  )
  select
    c.slug,
    c.coach_id,
    c.connected_at,
    m.last_message_at,
    coalesce(m.replied, false) as replied
  from c
  left join lateral (
    select
      max(mc.last_message_at) as last_message_at,
      bool_or(mc.has_inbound) as replied
    from public.messaging_conversations mc
    where mc.coach_id = c.coach_id
      and c.member_id is not null
      and mc.prospect_linkedin_provider_id = c.member_id
  ) m on true;
$$;

revoke all on function public.other_coach_contacts(uuid, text[]) from public, anon, authenticated;
grant execute on function public.other_coach_contacts(uuid, text[]) to service_role;
