# Unipile V2: morning review (24 Dec 2026)

The move is built and waiting on a branch called `unipile-v2` (job 282). The live app is unchanged: every account is still on V1 and no messages were sent.

**It has not been tried on the real V2 yet**, because the V2 key wasn't in `.env.local` this morning. I tested it against a stand-in that answers the way Unipile's V2 guide says V2 does. The first real check comes when you add the key.

## What I need from you

1. **Set up V2 (about 10 minutes).**
   - Sign up at [dashboardv2.unipile.com/register](https://dashboardv2.unipile.com/register). Create an organisation, an application, then a **Service Key** (not an Account API Key).
   - In the V1 dashboard, click **Migrate to V2**, paste the key and choose **subscription with accounts and settings**.
   - Add this line to `.env.local` in the main app folder: `UNIPILE_V2_API_KEY=` followed by the key.
2. **Tell me the key is in.** I run the checks that only read, on your own accounts, and tell you what came back.
3. **Pick the day.** I suggest your own accounts today, and everyone else on Sunday 27 December, which gives yours three days to show up problems.

LinkedIn, Google, Outlook, Instagram and Messenger move without anyone reconnecting. WhatsApp has to be scanned again: 12 coach accounts and our 2 Support lines. Coaches' WhatsApp stays on V1 until each one does it.

## What's built

| What | How it works |
|---|---|
| **The move** | Accounts move one at a time and can go back to V1 the same way. Sends and syncs are held for a few minutes while they move, then start again by themselves. |
| **No doubles** | Messages V1 already brought in are not counted as new on V2, so no false "new reply" alerts. |
| **Lead lists** | Add people → Sales Navigator shows the coach's own lead lists to pick from. The new list takes the lead list's name. This is what Hilary asked for. |
| **Bounced emails** | If an address doesn't exist, its automatic emails stop and the person's card says "Email bounced". |
| **New followers** | The person's card says "Followed you 24 Dec". |
| **Missed updates** | If we have an outage, a script asks Unipile for what we missed and brings it in. |
| **Sent invites** | Matched to people by their LinkedIn as well as the invite number. |

Coaches see the lead lists, bounces and followers only once their account is on V2.

## I checked

- Typecheck and the full app build pass.
- 1,327 of 1,328 tests pass. The one that fails (`campaignLeadActivity.test.ts`, the order of days in a campaign's people list) fails on `main` too. It depends on today's date and has nothing to do with this, so I left it alone.
- **A practice move of your own accounts**, reading real data with every change blocked: your LinkedIn matched 124 of 124 chats, and your Google calendars all matched.
- **The Support mailbox** matched 174 of 247 emails. The other 73 are from before 4 November, on the old mailbox connection. V1 can't open those today either. Every recent one matches.
- The database step that moves an account: forward, twice, back, and a failure half way. Other coaches' data was not touched.
- Unipile's updates to us: fakes and old ones are turned away, repeats are dropped, and we answer in under half a second.
- The lead list picker and "Followed you", on screen as Zander Demo with made-up data. My test rows are removed.

## Not proven until the key is in

- **People have the same LinkedIn ids on V2 as on V1.** If they don't, we stop and I rework it.
- A real send of each kind: connection request, message, InMail, email, post, WhatsApp, Messenger.
- Campaign videos. LinkedIn on V2 allows 20 MB of attachments on a message, and we allow videos up to 50 MB. Large ones may be refused.
- Reading real lead lists.

## Not built

- **Sending the person's email with an invite**, for when LinkedIn asks for it. I need to see one real refusal to recognise it.
- **Choosing between several Sales Navigator seats.** I need the key to see what a coach with two seats looks like.
- **Saving company size from a company search.** The app never searches for companies, so there is nothing to save.

## Decisions I made (overturn any of these)

1. **I added the new database columns and tables to the live database.** They only add to what's there, and the live app doesn't use them yet.
2. **New connections stay on V1** until your own accounts have run on V2 without trouble. Then one setting changes it.
3. **LinkedIn inboxes on V2 are checked every 4 hours**, not every hour, because V2 allows about 100 reads a day. Replies still arrive straight away through Unipile's updates.
4. **A bounce stops emails only.** LinkedIn and other steps carry on. A full mailbox or a spam block doesn't count as a bounce.
5. **Followers show on the person only**, not in Today.
6. **A WhatsApp scanned again keeps its old chats**, but only if it's the same phone number.
7. **If V2 says an account has an error, its campaigns pause**, the same as now. V2 also uses that word for short outages, so some may need restarting by hand.
8. Send pacing, warm-up, send times and daily targets are unchanged.

## Moving day, in order

Nothing here happens until you say so.

1. The key is in and my read-only checks pass.
2. You say ship. The code goes live with everyone still on V1. The key goes in Vercel too.
3. I set up Unipile's updates to the live app. That makes a second key, `UNIPILE_V2_WEBHOOK_SECRET`, which also goes in Vercel, and the app is deployed once more.
4. Your own LinkedIn and Google move. We send one real message of each kind together.
5. If that holds, click Migrate to V2 again to copy anyone who connected since. Then everyone except WhatsApp moves.
6. You scan the 2 Support WhatsApp lines. Then I message the WhatsApp coaches.

**Going back:** any account, or all of them, returns to V1 with one command. V1 stays connected until you agree to turn it off.

The commands, for whichever session runs this:

```
npx tsx scripts/unipile-switch.ts                               who is on which version
npx tsx scripts/unipile-switch.ts --webhook --go                step 3
npx tsx scripts/unipile-switch.ts --account <v1 id> --go        step 4
npx tsx scripts/unipile-switch.ts --all-except-whatsapp --go    step 5
npx tsx scripts/unipile-switch.ts --back <v2 id> --go           one back to V1 (or --back all)
npx tsx scripts/unipile-replay.ts --since <time> --go           bring in missed updates
```

Leave off `--go` to see what would happen without changing anything. `UNIPILE_NEW_ACCOUNTS=v2` in Vercel puts new connections on V2.
