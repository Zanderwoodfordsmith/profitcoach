-- Blueprint chat lives in Support (15 Dec, job 430). Each coach has one
-- Support chat for their whole Blueprint (topic 'blueprint', one per coach by
-- the existing created_by + topic index). Every message on a Blueprint page is
-- a reply in it, with the page chat it belongs to in section_key ("market:chat").
-- BCA sees it in the Support inbox with a number, grouped by page; the coach
-- still just sees the chat beside each page. practice_section_comments is kept
-- as it was (messages are copied over, not moved). Additive only.

alter table public.community_feedback_replies
  add column if not exists section_key text;

-- Page chat messages can be handed to someone (Pam, Zander, the coach).
alter table public.community_feedback_replies
  add column if not exists assignee_id uuid references public.profiles(id) on delete set null;

create index if not exists community_feedback_replies_section_key_idx
  on public.community_feedback_replies (report_id, section_key)
  where section_key is not null;

-- A reply with no page (sent from the inbox without one, by email, on
-- WhatsApp, or scheduled) goes on the page of the last message that had one.
create or replace function public.blueprint_chat_reply_page()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.section_key is null and exists (
    select 1
    from public.community_feedback_reports t
    where t.id = new.report_id
      and t.topic = 'blueprint'
  ) then
    select r.section_key
    into new.section_key
    from public.community_feedback_replies r
    where r.report_id = new.report_id
      and r.section_key is not null
    order by r.created_at desc
    limit 1;
  end if;
  return new;
end;
$fn$;

drop trigger if exists community_feedback_replies_blueprint_page_trg
  on public.community_feedback_replies;
create trigger community_feedback_replies_blueprint_page_trg
before insert on public.community_feedback_replies
for each row
execute procedure public.blueprint_chat_reply_page();

-- The coach reads the Blueprint chat beside each page (its own unread dots on
-- the Blueprint), so it isn't counted in their Support badge as well.
create or replace function public.coach_unread_support_reply_count(
  p_coach_id uuid default null
)
returns bigint
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  target uuid := coalesce(p_coach_id, auth.uid());
begin
  if target is null then
    return 0;
  end if;

  if target is distinct from auth.uid() then
    if not exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'admin'
    ) then
      return 0;
    end if;
  end if;

  return (
    select count(r.id)::bigint
    from public.community_feedback_reports t
    inner join public.community_feedback_replies r on r.report_id = t.id
    where t.created_by = target
      and t.topic is distinct from 'blueprint'
      and r.created_by is distinct from target
      and (
        t.coach_last_read_at is null
        or r.created_at > t.coach_last_read_at
      )
  );
end;
$fn$;
revoke all on function public.coach_unread_support_reply_count(uuid) from public;
grant execute on function public.coach_unread_support_reply_count(uuid) to authenticated;
