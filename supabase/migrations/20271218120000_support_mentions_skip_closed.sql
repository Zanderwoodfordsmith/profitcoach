-- A staff @mention on a closed (resolved) ticket no longer keeps the Support badge on,
-- like unread replies and new tickets (Zander, 18 Dec 2026: badge said 1 with no open tickets).
CREATE OR REPLACE FUNCTION public.admin_support_attention()
 RETURNS TABLE(report_id uuid, unread_replies bigint, mention boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.is_admin() then
    return;
  end if;

  return query
  with my_reads as (
    select r.report_id, r.last_read_at
    from public.support_admin_ticket_reads r
    where r.admin_id = uid
  ),
  unread_follow_ups as (
    select
      t.id as report_id,
      count(r.id)::bigint as unread_replies,
      false as mention
    from public.community_feedback_reports t
    left join my_reads rd on rd.report_id = t.id
    inner join public.community_feedback_replies r on r.report_id = t.id
    where t.assigned_to = uid
      and t.status <> 'resolved'
      -- From the coach: their own message, or one that came in by email (stored under a BCA author).
      and (
        r.created_by = t.created_by
        or r.unipile_email_id is not null
        or r.bird_message_id is not null
      )
      and (
        rd.last_read_at is null
        or r.created_at > rd.last_read_at
      )
    group by t.id
  ),
  unread_new as (
    select
      t.id as report_id,
      0::bigint as unread_replies,
      false as mention
    from public.community_feedback_reports t
    left join my_reads rd on rd.report_id = t.id
    where t.assigned_to = uid
      and t.status <> 'resolved'
      and rd.last_read_at is null
      -- A chat BCA started has nothing to read until the coach writes.
      and t.created_by_admin is null
      and t.source is distinct from 'admin_created'
      and not exists (
        select 1
        from public.community_feedback_replies r
        where r.report_id = t.id
      )
  ),
  mentioned as (
    select distinct
      n.report_id,
      0::bigint as unread_replies,
      true as mention
    from public.support_ticket_internal_notes n
    inner join public.community_feedback_reports t on t.id = n.report_id
    left join my_reads rd on rd.report_id = n.report_id
    where uid = any (n.mentioned_user_ids)
      and t.status <> 'resolved'
      and n.created_by <> uid
      and (rd.last_read_at is null or n.created_at > rd.last_read_at)
  )
  select
    x.report_id,
    coalesce(sum(x.unread_replies), 0)::bigint as unread_replies,
    bool_or(x.mention) as mention
  from (
    select * from unread_follow_ups
    union all
    select * from unread_new
    union all
    select * from mentioned
  ) x
  group by x.report_id;
end;
$function$;
