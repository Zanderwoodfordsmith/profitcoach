-- The Launch view took 5 seconds (7 Dec 2026): hundreds of small counts, and Sales Navigator asked of Unipile
-- for every launch coach on every load. Two counting functions, and a note of when we last saw Sales Navigator.

-- People on each coach's Pool by fit: ideal client people, and brought-in connections who are owners.
-- p_owner_titles are ilike patterns. Matches the counts in src/lib/practiceKnowledge/boardData.ts.
create or replace function public.launch_pool_counts(p_list_ids uuid[], p_owner_titles text[])
returns table (list_id uuid, fit text, people integer, owners integer)
language sql
stable
set search_path = public
as $fn$
  select
    i.list_id,
    i.fit,
    (count(*) filter (where i.source <> 'connections'))::integer,
    (count(*) filter (where i.source = 'connections' and i.job_title ilike any(p_owner_titles)))::integer
  from public.coach_lead_list_items i
  where i.list_id = any(p_list_ids)
  group by i.list_id, i.fit;
$fn$;

-- Per coach: synced connections, and people tagged VIP and Referral (the same person on two lists counts once).
create or replace function public.launch_network_counts(p_coach_ids uuid[])
returns table (coach_id uuid, connections integer, vip integer, referral integer)
language sql
stable
set search_path = public
as $fn$
  with network as (
    select c.coach_id, count(*)::integer as n
    from public.coach_network_connections c
    where c.coach_id = any(p_coach_ids)
    group by c.coach_id
  ),
  tagged as (
    select
      i.coach_id,
      (count(distinct coalesce(i.identity_key, '')) filter (where lower(t.tag) = 'vip'))::integer as vip,
      (count(distinct coalesce(i.identity_key, '')) filter (where lower(t.tag) = 'referral'))::integer as referral
    from public.coach_lead_list_items i
    cross join lateral unnest(i.tags) as t(tag)
    where i.coach_id = any(p_coach_ids) and i.tags <> '{}'::text[]
    group by i.coach_id
  )
  select ids.id, coalesce(network.n, 0), coalesce(tagged.vip, 0), coalesce(tagged.referral, 0)
  from unnest(p_coach_ids) as ids(id)
  left join network on network.coach_id = ids.id
  left join tagged on tagged.coach_id = ids.id;
$fn$;

revoke all on function public.launch_pool_counts(uuid[], text[]) from public, anon, authenticated;
revoke all on function public.launch_network_counts(uuid[]) from public, anon, authenticated;
grant execute on function public.launch_pool_counts(uuid[], text[]) to service_role;
grant execute on function public.launch_network_counts(uuid[]) to service_role;

alter table public.linkedin_outreach_accounts
  add column if not exists sales_navigator_seen_at timestamptz;
