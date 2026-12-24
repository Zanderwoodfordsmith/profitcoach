-- Job 282: moving Unipile from v1 to v2, one account at a time.
-- Additive only: with no v2 account in use, nothing here is read.
--
-- An account's version comes from its id (v2 ids start "acc_"), so there is
-- no version column to fall out of step. v2_switched_at is when the app moved
-- the account over: the inbox sync takes nothing older, so no message comes
-- in twice. Null = on v1, or first connected on v2.
--
-- unipile_id_map: every id the switch rewrote, so it can be put back.
-- unipile_webhook_events: v2 events already taken in, so a repeat is dropped.
--   Ids and outcomes only, never the message.

alter table public.linkedin_outreach_accounts
  add column if not exists v2_switched_at timestamptz;
alter table public.platform_unipile_accounts
  add column if not exists v2_switched_at timestamptz;
alter table public.support_whatsapp_lines
  add column if not exists v2_switched_at timestamptz;

create table if not exists public.unipile_id_map (
  kind text not null check (kind in ('account', 'chat', 'email')),
  v1_id text not null,
  v2_id text not null,
  account_v1_id text not null,
  created_at timestamptz not null default now(),
  primary key (kind, account_v1_id, v1_id)
);
create index if not exists unipile_id_map_v2_idx
  on public.unipile_id_map (kind, v2_id);

alter table public.unipile_id_map enable row level security;
drop policy if exists unipile_id_map_no_client on public.unipile_id_map;
create policy unipile_id_map_no_client
  on public.unipile_id_map
  for all
  using (false)
  with check (false);

create table if not exists public.unipile_webhook_events (
  id text primary key,
  type text not null,
  account_id text,
  status text not null default 'received' check (status in ('received', 'done', 'failed')),
  detail text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists unipile_webhook_events_created_idx
  on public.unipile_webhook_events (created_at desc);

alter table public.unipile_webhook_events enable row level security;
drop policy if exists unipile_webhook_events_no_client on public.unipile_webhook_events;
create policy unipile_webhook_events_no_client
  on public.unipile_webhook_events
  for all
  using (false)
  with check (false);

-- v2 tells us when an email bounces and when someone follows the coach.
-- email_preferences is checked before every automatic email, so a bounced
-- address is held there: no more go to it.
alter table public.email_preferences
  add column if not exists bounced_at timestamptz,
  add column if not exists bounce_reason text;
alter table public.coach_intent_signals
  drop constraint if exists coach_intent_signals_kind_check;
alter table public.coach_intent_signals
  add constraint coach_intent_signals_kind_check
  check (kind in ('post_comment', 'post_reaction', 'invite_received', 'profile_view', 'follow'));

-- Moves one account between versions in a single transaction, so it is never
-- left half moved. Each jsonb is {"old id": "new id"}, except p_invites, which
-- is {"LinkedIn person id": "their invitation id now"}. Run by
-- scripts/unipile-switch.ts, both ways; running it twice changes nothing more.
create or replace function public.unipile_switch_account(
  p_from text,
  p_to text,
  p_switched_at timestamptz,
  p_chats jsonb default '{}'::jsonb,
  p_emails jsonb default '{}'::jsonb,
  p_messages jsonb default '{}'::jsonb,
  p_invites jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  to_v2 boolean := p_to like 'acc\_%';
  v1_account text := case when p_to like 'acc\_%' then p_from else p_to end;
  owner uuid;
  done jsonb := '{}'::jsonb;
  n integer;
begin
  if coalesce(p_from, '') = '' or coalesce(p_to, '') = '' or p_from = p_to then
    raise exception 'Two different account ids are needed';
  end if;

  select coach_id into owner
  from linkedin_outreach_accounts
  where unipile_account_id in (p_from, p_to)
  limit 1;

  update linkedin_outreach_accounts
  set unipile_account_id = p_to,
      v2_switched_at = case when to_v2 then p_switched_at end,
      sync_backoff_until = null,
      -- Due straight away: the next inbox run catches up on the new side.
      last_synced_at = null
  where unipile_account_id = p_from;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('coach_accounts', n);

  update platform_unipile_accounts
  set unipile_account_id = p_to,
      v2_switched_at = case when to_v2 then p_switched_at end
  where unipile_account_id = p_from;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('platform_accounts', n);

  update support_whatsapp_lines
  set unipile_account_id = p_to,
      v2_switched_at = case when to_v2 then p_switched_at end
  where unipile_account_id = p_from;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('support_lines', n);

  update coach_unipile_calendar_prefs
  set unipile_account_id = p_to
  where unipile_account_id = p_from;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('calendars', n);

  update sales_nav_import_runs
  set unipile_account_id = p_to
  where unipile_account_id = p_from;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('imports', n);

  update messaging_conversations
  set unipile_account_id = p_to,
      unipile_chat_id = coalesce(p_chats ->> unipile_chat_id, unipile_chat_id)
  where unipile_account_id = p_from;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('conversations', n);

  if owner is not null then
    update linkedin_campaign_leads
    set unipile_chat_id = p_chats ->> unipile_chat_id
    where coach_id = owner and p_chats ? unipile_chat_id;
    get diagnostics n = row_count;
    done := done || jsonb_build_object('lead_chats', n);

    update linkedin_campaign_leads
    set metadata = jsonb_set(
      metadata, '{open_profile_chat_id}', p_chats -> (metadata ->> 'open_profile_chat_id')
    )
    where coach_id = owner and p_chats ? (metadata ->> 'open_profile_chat_id');
    get diagnostics n = row_count;
    done := done || jsonb_build_object('lead_inmails', n);

    update linkedin_campaign_leads
    set invitation_id = p_invites ->> linkedin_provider_id
    where coach_id = owner
      and invitation_id is not null
      and p_invites ? linkedin_provider_id
      and invitation_id <> p_invites ->> linkedin_provider_id;
    get diagnostics n = row_count;
    done := done || jsonb_build_object('lead_invites', n);

    update messaging_messages m
    set unipile_message_id = p_messages ->> m.unipile_message_id
    where m.coach_id = owner
      and p_messages ? m.unipile_message_id
      and not exists (
        select 1 from messaging_messages other
        where other.unipile_message_id = p_messages ->> m.unipile_message_id
      );
    get diagnostics n = row_count;
    done := done || jsonb_build_object('messages', n);
  end if;

  update support_whatsapp_chats c
  set unipile_chat_id = p_chats ->> c.unipile_chat_id
  from support_whatsapp_lines l
  where l.id = c.line_id
    and l.unipile_account_id = p_to
    and p_chats ? c.unipile_chat_id;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('support_chats', n);

  -- The Support mailbox tells old emails from new by these.
  update community_feedback_reports
  set unipile_account_id = p_to,
      unipile_email_id = coalesce(p_emails ->> unipile_email_id, unipile_email_id)
  where unipile_account_id = p_from;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('support_tickets', n);

  update community_feedback_replies
  set unipile_email_id = p_emails ->> unipile_email_id
  where p_emails ? unipile_email_id;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('support_replies', n);

  update support_mailbox_seen_emails
  set email_id = p_emails ->> email_id
  where p_emails ? email_id;
  get diagnostics n = row_count;
  done := done || jsonb_build_object('support_seen', n);

  if to_v2 then
    insert into unipile_id_map (kind, account_v1_id, v1_id, v2_id)
    select 'account', v1_account, p_from, p_to
    union all
    select 'chat', v1_account, key, value from jsonb_each_text(p_chats)
    union all
    select 'email', v1_account, key, value from jsonb_each_text(p_emails)
    on conflict (kind, account_v1_id, v1_id) do update set v2_id = excluded.v2_id;
  end if;

  return done;
end;
$$;

revoke all on function public.unipile_switch_account(text, text, timestamptz, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.unipile_switch_account(text, text, timestamptz, jsonb, jsonb, jsonb, jsonb)
  to service_role;
