# Unipile V2: morning review (24 Dec 2026)

The move is built and waiting on a branch called `unipile-v2` (job 282). The live app is unchanged: every account is still on V1 and no messages were sent.

**The copy to V2 is done and the read-only checks on your own accounts pass** (24 Dec, 07:40). 98 accounts are on V2. Nothing has been sent from V2 yet.

## What I need from you

1. **Swap the V2 key.** It showed up in an error message in our session on your Mac, and it opens every connected account. Create a new Service Key, put it in `.env.local` as `UNIPILE_V2_API_KEY`, add it to Vercel, then delete the old one.
2. **Say ship** when you're happy. The code goes live with everyone still on V1.
3. **Pick the day.** I suggest your own accounts today, and everyone else on Sunday 27 December, which gives yours three days to show up problems.

LinkedIn, Google, Outlook, Instagram and Messenger move without anyone reconnecting. WhatsApp has to be scanned again: 9 coaches who have it working, and our 2 Support lines. Coaches' WhatsApp stays on V1 until each one does it.

**Not copied:** the Google accounts of Yair Emanuel and Maciej Pedziwiatr (their sign-in has already run out on V1, so they need to reconnect Google either way), Rolando Vilarreal's Messenger (never finished connecting), and an old LinkedIn connection of yours that had stopped.

**Copied, but need a fresh sign-in:** Terence Monaghan's LinkedIn and James Ahearne's Outlook email are signed out on V1 too. Mark Bladon's Google calendar and Taff Kara's Sales Navigator work on V1 but came across signed out, so they stay on V1 until they reconnect.

## What the real V2 showed

Five things Unipile's guide doesn't mention. All are fixed and tested on your accounts.

| What V2 does | What would have gone wrong |
|---|---|
| Puts the inbox name in front of LinkedIn chat ids | No LinkedIn chat would have matched. The practice move stopped itself. |
| Gives both people in a chat the same ids | If two coaches messaged each other, one of them would have lost the message |
| Writes LinkedIn post ids differently | Old posts imported a second time, and comments and likes not loading |
| Puts `LEAD_` in front of lead list ids | The lead list picker would not have worked |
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
| **Sent invites** | Matched to people by their LinkedIn as well as the invite number. |

Coaches see the lead lists, bounces and followers only once their account is on V2.

## I checked

- Typecheck and the full app build pass.
- 1,330 of 1,331 tests pass. The one that fails (`campaignLeadActivity.test.ts`, the order of days in a campaign's people list) fails on `main` too. It depends on today's date and has nothing to do with this, so I left it alone.
- **A practice move of your own accounts on the real V2**, changing nothing: your LinkedIn matched 124 of 124 chats, the newest five open with the same people in them, and both your Google accounts are ready.
- **V1 and V2 side by side on your accounts**: chats, messages, connections, invites, posts, comments, likes, saved searches, your LinkedIn score and emails all came back the same. The people have the same LinkedIn ids, which was the check that could have stopped the move.
- **Reading a real lead list and a real Sales Navigator search** on V2: name, job, company and location filled in for all 10 people I looked at in each.
- **The Support mailbox**, against the stand-in only so far, matched 174 of 247 emails. The other 73 are from before 4 November, on the old mailbox connection. V1 can't open those today either. Every recent one matches.
- The database step that moves an account: forward, twice, back, and a failure half way. Other coaches' data was not touched.
- Unipile's updates to us: fakes and old ones are turned away, repeats are dropped, and we answer in under half a second.
- The lead list picker and "Followed you", on screen as Zander Demo with made-up data. My test rows are removed.

## Not proven yet

- Other coaches' accounts. Instagram especially, as you don't have one: V2 may write its chat ids differently too. The practice move reads them and stops if they don't match.
- Unipile's live updates, which need the code to be live first.
- A real send of each kind: connection request, message, InMail, email, post, WhatsApp, Messenger.
- Campaign videos. LinkedIn on V2 allows 20 MB of attachments on a message, and we allow videos up to 50 MB. Large ones may be refused.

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
6. **A WhatsApp scanned again keeps its old chats**, but only if it's the same phone number.
7. **If V2 says an account has an error, its campaigns pause**, the same as now. V2 also uses that word for short outages, so some may need restarting by hand.
8. Send pacing, warm-up, send times and daily targets are unchanged.

## Moving day, in order

Nothing here happens until you say so.

1. ~~The key is in and my read-only checks pass.~~ Done 24 Dec.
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
