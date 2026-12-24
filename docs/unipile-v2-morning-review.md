# Unipile V2: morning review (24 Dec 2026)

The move is built and waiting on a branch called `unipile-v2` (job 282). The live app is unchanged: every account is still on V1 and no messages were sent.

**The copy to V2 is done, and a practice move of every coach passes** (24 Dec, reading only). 98 accounts are on V2. Nothing has been sent from V2 yet.

## What I need from you

1. **Add the V2 keys to Vercel**: `UNIPILE_V2_API_KEY`, and the updates key I make in step 1 of moving day.
2. **Say ship.** The code goes live with everyone still on V1.
3. **Have the two Support phones to hand** (07540 888016 and 07981 269644), to scan WhatsApp again.
4. **Two people for the test sends**: one you're connected to on LinkedIn, and one you aren't.

**The day: everything on Christmas Day** (Zander, 24 Dec). Campaigns are already off then for all 23 coaches sending, and stay off until Monday 28 December. No posts, scheduled messages or calls are booked from the 25th to the 27th either. So the first campaign sends on V2 are on Monday from 7am: check them that morning.

LinkedIn, Google, Outlook, Instagram and Messenger move without anyone reconnecting. WhatsApp has to be scanned again: 9 coaches who have it working, and our 2 Support lines. Coaches' WhatsApp stays on V1 until each one does it. The blue band at the top of the app asks them.

**Not copied:** the Google accounts of Yair Emanuel and Maciej Pedziwiatr (their sign-in has already run out on V1, so they need to reconnect Google either way), Rolando Vilarreal's Messenger (never finished connecting), and an old LinkedIn connection of yours that had stopped.

**Copied, but need a fresh sign-in:** Terence Monaghan's LinkedIn and James Ahearne's Outlook email are signed out on V1 too. Mark Bladon's Google calendar and Taff Kara's Sales Navigator work on V1 but came across signed out, so they stay on V1 until they reconnect.

## What the real V2 showed

Seven things Unipile's guide doesn't mention. All are fixed, and tested on real accounts.

| What V2 does | What would have gone wrong |
|---|---|
| Puts the inbox name in front of LinkedIn chat ids | No LinkedIn chat would have matched. The practice move stopped itself. |
| Gives both people in a chat the same ids | If two coaches messaged each other, one of them would have lost the message |
| Writes LinkedIn post ids differently | Old posts imported a second time, and comments and likes not loading |
| Puts `LEAD_` in front of lead list ids | The lead list picker would not have worked |
| Gives Instagram people a different id | Instagram chats would have lost who they are with, and new messages would have gone to the wrong id. Found on coaches' accounts. |
| Gives Outlook calendars a new id | Peter Fairley's and Mark Hodgkinson's busy times would not have blocked their booking pages |
| Lists Sales Navigator chats separately | Our 4-hourly catch-up would have skipped them |

I also changed how WhatsApp is scanned again. V2 already holds a signed-out copy of each one, and Unipile's guide says it refuses a second connection to the same account, so the scan now signs in to that copy.

## What's built

| What | How it works |
|---|---|
| **The move** | Accounts move one at a time and can go back to V1 the same way. Sends and syncs are held for a few minutes while they move, then start again by themselves. |
| **No doubles** | Messages V1 already brought in are not counted as new on V2, so no false "new reply" alerts. |
| **Lead lists** | Add people → Sales Navigator shows the coach's own lead lists to pick from. The new list takes the lead list's name. This is what Hilary asked for. |
| **Bounced emails** | If an address doesn't exist, its automatic emails stop and the person's card says "Email bounced". |
| **New followers** | The person's card says "Followed you 24 Dec". |
| **Missed updates** | If we have an outage, a script asks Unipile for what we missed and brings it in. |
| **The reconnect band** | The blue band at the top asks a coach to sign in again, one account at a time, with a button that starts it. It shows only once new sign-ins go to V2, and only for accounts we couldn't move ourselves. It goes when they've done it. |
| **Sent invites** | Matched to people by their LinkedIn as well as the invite number. |

Coaches see the lead lists, bounces and followers only once their account is on V2.

## I checked

- Typecheck and the full app build pass.
- 1,334 of 1,335 tests pass. The one that fails (`campaignLeadActivity.test.ts`, the order of days in a campaign's people list) fails on `main` too. It depends on today's date and has nothing to do with this, so I left it alone.
- **A practice move of your own accounts on the real V2**, changing nothing: your LinkedIn matched 124 of 124 chats, the newest five open with the same people in them, and both your Google accounts are ready.
- **A practice move of every coach, reading only.** Everyone signed in on V2 is ready: 38 LinkedIn, 27 Google (with the Support mailbox), 7 Outlook and 9 Instagram. The only ones held back are the ones listed above.
- **Calendar events made on V1 open on V2** with the ids we hold: six booked calls on Google, and events on both Outlook calendars. So cancelling a booked call should still take it out of the calendar. I haven't deleted one to prove it.
- **The reconnect band** on screen as Zander Demo, on a computer and a phone. Its button gets a real V2 sign-in page for LinkedIn and Google. I didn't sign in.
- **V1 and V2 side by side on your accounts**: chats, messages, connections, invites, posts, comments, likes, saved searches, your LinkedIn score and emails all came back the same. The people have the same LinkedIn ids, which was the check that could have stopped the move.
- **Reading a real lead list and a real Sales Navigator search** on V2: name, job, company and location filled in for all 10 people I looked at in each.
- **The Support mailbox** matched 174 of 247 emails. The other 73 are from before 4 November, on the old mailbox connection. V1 can't open those today either. Every recent one matches.
- The database step that moves an account: forward, twice, back, and a failure half way. Other coaches' data was not touched.
- Unipile's updates to us: fakes and old ones are turned away, repeats are dropped, and we answer in under half a second.
- The lead list picker and "Followed you", on screen as Zander Demo with made-up data. My test rows are removed.
- **This work and the other sessions' unsaved work together** (24 Dec, 14:00): typecheck passes, and so do all the tests but that same one.

## Not proven yet

- Someone signing in again through the band, start to finish. Watch the first one.
- Unipile's live updates, which need the code to be live first.
- A real send of each kind: connection request, message, InMail, email, post, WhatsApp, Messenger.
- Large campaign videos. LinkedIn on V2 allows 20 MB of attachments on a message, and we allow videos up to 50 MB. The three in running campaigns are all under 6 MB, so they're fine.

## Not built

- **Sending the person's email with an invite**, for when LinkedIn asks for it. I need to see one real refusal to recognise it.
- **Choosing between several Sales Navigator seats.** I need a coach who has two seats, to see what V2 shows for them.
- **Saving company size from a company search.** The app never searches for companies, so there is nothing to save.

## Decisions I made (overturn any of these)

1. **I added the new database columns and tables to the live database.** They only add to what's there, and the live app doesn't use them yet.
2. **New connections stay on V1** until your own accounts have run on V2 without trouble. Then one setting changes it.
3. **LinkedIn inboxes on V2 are checked every 4 hours**, not every hour, because V2 allows about 100 reads a day. Replies still arrive straight away through Unipile's updates.
4. **A bounce stops emails only.** LinkedIn and other steps carry on. A full mailbox or a spam block doesn't count as a bounce.
5. **Followers show on the person only**, not in Today.
6. **An account signed in to again keeps its chats and bookings**, but only if it's the same account: the same phone number or email address.
7. **If V2 says an account has an error, its campaigns pause**, the same as now. V2 also uses that word for short outages, so some may need restarting by hand.
8. Send pacing, warm-up, send times and daily targets are unchanged.
9. **The band covers WhatsApp too**, so the Support messages to those coaches aren't needed. 14 coaches would see it today.

## Moving day, in order

Nothing here happens until you say so.

1. I set up Unipile's updates to the live app. That makes a second key, `UNIPILE_V2_WEBHOOK_SECRET`. You add both V2 keys to Vercel.
2. You say ship. The code goes live with everyone still on V1.
3. Your own LinkedIn and Google move. We send one real message of each kind together.
4. If that holds, click Migrate to V2 again to copy anyone who connected since. Then everyone except WhatsApp moves.
5. **Last of all**, `UNIPILE_NEW_ACCOUNTS=v2` goes in Vercel and the app is deployed once more. New sign-ins go to V2 and the band appears. Never before step 4, or every coach would see it.
6. You scan the 2 Support WhatsApp lines again.

**Going back:** any account, or all of them, returns to V1 with one command. V1 stays connected until you agree to turn it off.

The commands, for whichever session runs this:

```
npx tsx scripts/unipile-switch.ts                               who is on which version
npx tsx scripts/unipile-switch.ts --webhook --go                step 1
npx tsx scripts/unipile-switch.ts --account <v1 id> --go        step 3
npx tsx scripts/unipile-switch.ts --all-except-whatsapp --go    step 4
npx tsx scripts/unipile-switch.ts --back <v2 id> --go           one back to V1 (or --back all)
npx tsx scripts/unipile-replay.ts --since <time> --go           bring in missed updates
```

Leave off `--go` to see what would happen without changing anything.
