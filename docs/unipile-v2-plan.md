# Unipile v2 switch plan (job 282)

Prepared 21 Dec 2026. Goal: every coach's connected accounts run on Unipile v2 over Christmas, with no missed or double sends, and a way back to v1 for any account at any time.

Sources: Unipile v2 docs (https://developer.unipile.com/v2.0/llms.txt, migration pages read in full on 21 Dec), our code, and live counts from the database on 21 Dec.

---

## 1. The short version

- v1 is not being switched off and has no end date. We move because new features (Sales Navigator lead lists, InMail credits, Messenger) are v2 only.
- Unipile copies our accounts from v1 to v2. The copy keeps sessions for everything except WhatsApp. Both copies stay connected, and billing is the higher of the two peaks, not both added together.
- We build v2 **beside** v1 and switch **one account at a time** with a flag on the account. Zander's own LinkedIn first, then everyone. Any account can be flipped back to v1.
- Coach WhatsApp accounts stay on v1 until each coach reconnects, so nobody loses WhatsApp over Christmas.

## 2. What the card did not have (new risks found 21 Dec)

1. **Chat, message and email ids change too, not just account ids.** In v2 every id is the provider's own id. We hold v1 chat ids on 11,505 conversations and 1,629 campaign leads, and v1 message ids on 58,176 messages. Without care, the first v2 inbox sync treats old messages as new: duplicate messages, false "new reply" alerts, stop-on-reply firing on old replies, and Ava triaging old messages again (cost).
2. **v2 has its own rate limiter, set per account and per route.** LinkedIn defaults: about 10 calls a minute and 100 a day for each route (reading chats and messages included), about 100 profile lookups a day, and 50 invites a day (one every 10 seconds). Today we poll every LinkedIn inbox hourly, plus every 10 minutes from 3 to 4am, and look up profiles before sends. Cached answers don't count. Limits can be raised in the v2 dashboard, within bounds.
3. **Webhooks must answer within 5 seconds** or Unipile sends them again after 2 and 12 seconds. Our webhook route does all its work before it answers (up to 60 seconds). On v2 that means the same reply can be handled two or three times.
4. **While an account is connected on both versions, both send webhooks** for the same message. We must handle each account's events from one version only.
5. **Email replies thread differently.** v1 `reply_to` (the parent email) becomes `reply_to_message_id`. In v2, `reply_to` sets the Reply-To header. If we miss this, every threaded reply goes out with a broken Reply-To.
6. **Sending with files changes.** Multipart uploads become JSON with base64 files. Voice and video notes go in `attachments` with `send_mode: "native"`. Campaign videos go up to 50 MB, so the request is about 67 MB of JSON. Test a big one.
7. **Hosted connect has no `notify_url`.** The coach's id travels in `state` and comes back in the `account.add` / `account.reconnect` webhook and on the redirect. Our `/api/unipile/notify` route is replaced. The "connected" screen is now ours.
8. **Sales Nav imports in progress** use v1 cursors. v2 uses offset/limit, so a run must finish on v1 or restart from its row count.
9. **Unipile wants relation and invite lists polled "a few times a day at random times".** We poll connections hourly. On v2 the `relation.new` webhook should do the main work, with less polling as a backup.

## 3. How the switch works

**One flag per account.** Add `unipile_version` (`v1` | `v2`, default `v1`) to `linkedin_outreach_accounts`, `platform_unipile_accounts` and `support_whatsapp_lines`. Every call goes through one client that reads the account's version and calls v1 or v2. Nothing in the app calls Unipile directly any more (today `calendars.ts`, `support/whatsapp.ts`, `support/mailbox.ts`, `hostedAuth.ts`, `ava/alertsWhatsApp.ts`, `campaignLinkedInSend.ts`, `salesNavigator/startImport.ts`, `leads/leadCard.ts` and two scripts do).

**Id map.** New table `unipile_id_map (kind, v1_id, v2_id, account_v1_id, created_at)` with kind = account | chat | email | invite. Switching an account to v2:

1. Look up its v2 account (`GET /v2/accounts`, match `metadata.v1_account_id`).
2. Map its chats: list them on v1 (`GET /api/v1/chats?account_id=...&limit=250`, served by Unipile, not LinkedIn) and record each chat `id` against its `provider_id`, which is the v2 chat id.
3. Rewrite that account's ids in place: account id everywhere it is stored, chat ids on conversations, campaign leads and support WhatsApp chats.
4. Set `unipile_version = 'v2'` and record `v2_switched_at`.

Switching back runs the same map the other way. Rows stay correct whichever way we go.

**Message history is not mapped.** For a v2 account, the inbox sync only takes messages newer than `v2_switched_at` minus one hour. As a guard, it treats a message as already held if the same conversation has one with the same direction and text within 2 minutes. Old messages keep their v1 ids. Their attachments and reactions keep working through v1 while v1 stays connected. Emails already store the provider id in `metadata.provider_id`, which is the v2 email id, so email dedupe works directly.

**Webhooks.** A new route, `/api/unipile/v2/webhooks`, with one v2 endpoint subscribed to every event we use. It checks the `unipile-signature` HMAC, saves the event id (`evt_...`), drops repeats, answers 200 straight away and does the work in `after()`. Events for an account whose flag says v1 are ignored, and the v1 route ignores events for v2 accounts. Event names: `message.new`, `message.reaction.new`, `message.receipt.read`, `relation.new`, `email.new` (inbox vs sent from the folder role, which replaces `mail_received` / `mail_sent`), `account.add`, `account.reconnect`, `account.remove`, `account.status.disconnected` / `errored` / `running`.

**Rate limits.** Treat `429 api/too_many_requests` as "wait `retry-after` seconds", not as a long account backoff. Treat `429 provider/too_many_requests` as today's back-off. Let webhooks do the main work and poll v2 LinkedIn inboxes every 4 hours plus one deep sync a night. The Zander pilot reads the `x-ratelimit-*` headers for 24 hours before anyone else moves.

## 4. Call map (v1 → v2, only what we use)

All v2 paths start `https://api.unipile.com/v2` (no DSN). The account id is in the path: `/v2/{acc}/...`. Paging is offset/limit (or `next_cursor` where the provider needs it).

| We call (v1) | v2 | Notes |
|---|---|---|
| `GET /accounts`, `GET/DELETE /accounts/:id` | `/v2/accounts`, `/v2/accounts/:id` | `type` → `provider` (lowercase) |
| `POST /hosted/accounts/link` | `POST /v2/auth/link` | `providers` lowercase, `redirect_uri`, `expires_on`, `state` = coach or admin id; reconnect sends `account_id` and no `providers` |
| `GET /chats` | `GET /{acc}/chats`; LinkedIn uses inboxes: `/{acc}/inboxes/:inbox_id/chats` | `unread` → `is_unread` |
| `POST /chats` | `POST /{acc}/chats/send` | `attendees_ids` → `users_ids`; options under `specifics.linkedin.classic` / `sales_navigator` (InMail: check the startchat reference) |
| `GET /chats/:id`, `/chats/:id/messages` | `/{acc}/chats/:chat_id`, `/{acc}/chats/:chat_id/messages` | message `sender_attendee_id` → `sender_id`, `seen` → `is_seen` |
| `POST /chats/:id/messages` | `POST /{acc}/chats/:chat_id/messages/send` | JSON only; files base64; voice/video = attachment + `send_mode: "native"`; `typing_duration` gone |
| `GET /chats/:id/attendees`, `/chat_attendees`, `/chat_attendees/:id` | removed | 1:1 chats carry the other person on the chat object; groups use `/participants` |
| `GET /messages/:id`, reactions, edit, delete, attachments | under `/{acc}/chats/:chat_id/messages/:id/...` | needs the chat id as well |
| `GET /users/:id`, `/users/me` | `/{acc}/users/:user_id` (`me` for self) | `linkedin_sections` → `with_sections`; `headline` → `description`, `public_profile_url` → `profile_url`; about 100 a day |
| `GET /users/relations` | `/{acc}/users/me/relations` | |
| `POST /users/invite` | `POST /{acc}/users/me/relation-requests` | `provider_id` → `user_id`; weekly-limit refusal is `403 provider/usage_limit_reached` |
| `GET /users/invite/sent`, `/received` | `GET /{acc}/users/me/relation-requests?type=sent` / `received` | `cursor` → `next_cursor` |
| `DELETE /users/invite/sent/:id` | `POST /{acc}/users/me/relation-requests/:id/cancel` | |
| `POST /users/follow` | `POST /{acc}/users/:user_id/follow` | check reference |
| `POST /linkedin/search` (URL) | Classic URL: `POST /{acc}/linkedin/search`; Sales Nav URL: `POST /{acc}/linkedin/sales-navigator/search` | `cursor` → `offset`; results `name` → `display_name`, `public_profile_url` → `profile_url`; 2,500 results a day with Sales Nav |
| `GET /linkedin/search/parameters` | `/{acc}/linkedin/search/parameters` or `/linkedin/sales-navigator/search/parameters` | type names renamed (`REGION` → `LOCATION`, `LEAD_LISTS` → `LEAD_LIST`) |
| `GET /linkedin/company/:id` | `/{acc}/linkedin/company/:company_id` | `employee_count` → `insights.headcount` (company sizes use this) |
| `POST /linkedin` (raw, SSI) | `POST /{acc}/linkedin` | `request_url` → `url` |
| `POST /posts`, `GET /posts/:id`, comments, reactions, `/users/:id/posts` | `/{acc}/posts...`, `/{acc}/users/:user_id/posts` | `external_link` gone (link previews work differently, recheck job 468's link fix); `as_organization` → `post_as` |
| `GET /emails`, `/emails/:id`, `PUT`, `DELETE`, attachments | `/{acc}/emails...`; `PUT` → `/read`, `/unread`, `/modify` | no `role` filter: use folders; email `id` = v1 `provider_id` |
| `POST /emails` | `POST /{acc}/emails/send` | JSON; `body` → `html` / `plain_text`; **`reply_to` → `reply_to_message_id`**; files base64 |
| `GET /calendars...` | `/{acc}/calendars...` | `time_zone` → `timezone` |
| `/webhooks` | `/v2/webhooks/endpoints` | one endpoint, all events |
| new | `GET /{acc}/linkedin/sales-navigator/lead-lists`, `POST /{acc}/linkedin/sales-navigator/lead-lists/:list_id?offset&limit` | the lead-list import Hilary asked for |
| new | `GET /{acc}/linkedin/inmail-credits` | |

Unused v1 helpers to delete rather than port: `syncUnipileChatHistory`, `syncUnipileAccountMessaging` (no callers).

## 5. Where our ids live (live counts, 21 Dec)

| Id | Tables | Rows | At switch |
|---|---|---|---|
| Account | `linkedin_outreach_accounts` (100: 41 LinkedIn of which 39 working, 29 Google, 8 Outlook, 9 Instagram, 12 WhatsApp, 1 Messenger), `platform_unipile_accounts` (1, Support Gmail), `support_whatsapp_lines` (2), `coach_unipile_calendar_prefs` (24), plus `messaging_conversations`, `sales_nav_import_runs`, `community_feedback_reports`, `inbox_sync_runs` | 103 accounts | rewrite via map |
| Chat | `messaging_conversations.unipile_chat_id` (11,505), `linkedin_campaign_leads.unipile_chat_id` (1,629), `support_whatsapp_chats` (112) | | rewrite via map; WhatsApp chats come back new after the reconnect |
| Message | `messaging_messages.unipile_message_id` (58,176), `ava_reply_triage.message_id` (3,248) | | not mapped: cut-off at switch time + dedupe guard |
| Email | `metadata.provider_id` on email messages, `support_mailbox_seen_emails` (27), `community_feedback_*.unipile_email_id` (160) | | already provider ids, or map from `provider_id` |
| Invite | `linkedin_campaign_leads.invitation_id` (3,524 still waiting) | | after switch, refresh from v2's sent list, matched on the person's LinkedIn id |
| LinkedIn person | `linkedin_provider_id` on contacts, leads, conversations | | expected to be the same in v2: **first pilot check, go/no-go** |

WhatsApp: 12 coach accounts (9 working, 3 already disconnected or connecting) and BCA's 2 Support lines need a fresh QR scan on v2.

## 6. Timeline

| When | Who | What |
|---|---|---|
| Mon 21 Dec | Zander | Sign up on v2 (dashboardv2.unipile.com), create the organisation and application, create a **Service Key**, then in the v1 dashboard click Migrate to V2 and copy the subscription **with accounts and settings**. Send the key to the build session (it goes in `.env.local` and Vercel as `UNIPILE_V2_API_KEY`). Send Unipile the questions in section 9. |
| Mon night | Build session | Overnight build on branch `unipile-v2`, steps 1 to 8 below. Morning review at `docs/unipile-v2-morning-review.md`. |
| Tue 22 Dec | Zander + session | Review, then **ship dark**: every account still on v1, nothing changes for coaches. Switch Zander's own LinkedIn and Google to v2. |
| Tue to Wed | Session | 24-hour pilot on Zander's accounts (section 7). Fix what breaks. |
| Thu 24 or Sun 27 Dec (Zander picks) | Session, Zander on hand | Switch everything except coach WhatsApp (section 8). Zander rescans the 2 Support WhatsApp lines. |
| 28 Dec to early Jan | Session | Ask the WhatsApp coaches to reconnect (one Support message each). Build the Sales Nav lead-list picker and Messenger send. When every account has been on v2 for a week, delete the v1 copies and the v1 code. |

Working time: one overnight build, then about a day of pilot fixes.

## 7. Build steps (for the build session)

1. Add `unipile_version`, `v2_switched_at` and the `unipile_id_map` table (additive migration).
2. `src/lib/unipile/client.ts` keeps its function names and return shapes. Each function takes the account, picks v1 or v2, and turns v2 answers back into the shapes callers expect today. Callers don't change. Move every direct Unipile `fetch` outside the client into it.
3. v2 calls per section 4: `X-API-KEY` header, base URL `https://api.unipile.com/v2`, JSON bodies, base64 files.
4. 429 handling per section 3; read `retry-after`.
5. v2 webhook route (signature, event-id dedupe, `after()`), plus the version check on both routes. Make the v1 route answer fast with `after()` too.
6. Hosted connect on v2 (`/v2/auth/link`, `state`, our own success page) for accounts that start or reconnect on v2. New accounts start on v2 once the switch is done.
7. Switch script `scripts/unipile-switch.ts --account <id> | --all-except-whatsapp | --back <id>`: map, rewrite, flag, catch-up sync. Dry-run by default; prints what it would change.
8. Inbox sync for v2 accounts: cut-off at `v2_switched_at`, dedupe guard, poll every 4 hours plus nightly. Connections sync leans on `relation.new`.
9. Tests: unit tests for the v2 to v1 shape adapters, the webhook dedupe, and the switch script on a copy of one account's rows.

Do not change: send pacing, warm-up, send windows, daily targets.

### 7b. v2 extras Zander added (21 Dec)

Small things v2 makes possible. Build them with the switch, after steps 1 to 9.

10. **Replay missed updates.** A script, `scripts/unipile-replay.ts --since <time>`, that reads Unipile's delivery history (List all Webhook Conversations) for that window and replays the failed ones (Replay a Webhook Event). The event-id dedupe from step 5 makes replays safe. Try it once during the pilot.
11. **Bounced emails.** On `email.new.bounce`, find the campaign lead by the bounced address (fetch the bounce with `bounce_id` if needed). Stop their campaign emails with a "bounced" stop reason, and flag the address on Contacts. Today bounces are only left out of the "they wrote back" check, and the campaign keeps emailing the address.
12. **Sales Navigator extras.**
    - Save `headcount_range` from Sales Nav company search.
    - Match sent invites to leads by profile link (`public_identifier` / `profile_url`) as well as by invite id.
    - When LinkedIn wants the person's email to send an invite, pass `specifics.user_email` if we have it. Otherwise skip that person with a clear reason.
    - Coaches with more than one Sales Nav seat: list the seats (List Available Contracts) and use the one picked (Select a Contract).
13. **New follower.** On `follower.new`, store the follow. If the person is in the coach's Contacts or Pipeline, show "Followed you" with the date on them.

## 8. Switch day run-sheet

1. Pause the outreach cron, LinkedIn publish-due and Sales Nav import ticks (a flag the crons read, not a deploy). Wait for running Sales Nav imports to finish.
2. Rerun Migrate to V2 in the v1 dashboard so accounts connected since Monday are copied too.
3. `scripts/unipile-switch.ts --all-except-whatsapp` (dry run, read it, then for real).
4. Check: every switched account shows running in v2; a test webhook arrives; one send per provider type from Zander's accounts.
5. Turn the crons back on. Watch the first two outreach runs, the first inbox sync and the webhook log for an hour.
6. Zander rescans the 2 Support WhatsApp lines on v2.
7. Board: note what was checked on job 282.

**Going back:** `scripts/unipile-switch.ts --back <id>` (or `--all`) flips accounts to v1 and rewrites ids from the map. v1 stays connected the whole time, so this is safe at any point until we delete the v1 copies.

## 9. Questions for Unipile (send Monday; their Christmas cover may be thin)

1. Once an account is on both v1 and v2, does deleting the v1 copy log out the v2 one?
2. Are LinkedIn user ids in v2 the same as v1 `provider_id` (ACoA...)? (The pilot checks this too.)
3. Are v1 invitation ids the same as v2 relation-request ids?
4. Is the 100-a-day limit on reading chats and messages counted per route template or per chat? Is hourly polling of about 40 LinkedIn inboxes all right if webhooks are on?
5. Who covers support between 24 Dec and 2 Jan?

## 10. Decisions I made (overturn any of these)

1. **Switch per account with a flag**, not all at once. It costs some code but gives Zander-first, WhatsApp-later and per-account roll-back.
2. **Old messages are not mapped to v2 ids.** v2 sync starts at the switch time, with a dedupe guard. Old attachments and reactions keep working through v1 until v1 is turned off.
3. **Coach WhatsApp stays on v1** until each coach rescans. Nobody's WhatsApp drops over Christmas.
4. **Inbox polling slows to every 4 hours on v2**, with webhooks doing the main work, to fit v2's default limits. If the pilot shows headroom, we keep hourly.
5. **The Sales Nav lead-list picker and Messenger send come after the switch**, not before. They're the reason to move but not needed for the switch itself.
6. **Ship the v2 code dark before Christmas** (everyone on v1), then switch accounts with the script, so switching needs no deploy.
