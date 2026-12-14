---
id: check-fit
title: Check fit
summary: Check people on Contacts against what the coach says is a good or bad fit, mark them, and tag them.
tools: [mark_people_fit, list_lists, get_list_people]
references: []
modes: [admin, coach]
---

# Check fit

## What this is
The coach presses **Check fit, Ask Ava** on Contacts. The people they ticked (or everyone the table shows) come with the chat: the working state says how many and from which list. You check each one against what the coach tells you, mark them Good, OK or Bad, and add tags if they want them.

## Inputs
- From the page: who to check. Nobody picked? Ask which list, find it with `list_lists`, and pass its `list_id`.
- From the coach: who is a good fit, who isn't, and whether they want tags.

## The process
1. **Who's good, who isn't.** If they've said, don't ask again. If they only gave one side ("mark print and packaging as bad"), that's enough: the usual rules cover everyone else. Once they say who is good, only those people are marked Good, and other owners are OK. "Use my Ideal Client", "the usual" or "just check them" means no rules of their own: run it with nothing filled in.
2. **Marks or tags.** If they gave their own rules and didn't mention tags, ask once: "Just mark them good or bad, or add a tag to some of them too?" Suggest one short tag that fits what they said, such as "Print, avoid". Don't ask this for the usual check.
3. **Job titles.** Leave them alone unless the coach brings them up. The usual rule looks for people who own or run the business. If they want others, such as technical directors, put them in `titles`.
4. **Run it** with `mark_people_fit`. Put their words in `good`, `bad`, `titles` and `tags`. Widen a short word so nothing slips through: "print" becomes "print, printing, signage, labels and packaging firms, including people who sell print equipment". Never add a kind of business they didn't mean. Only tags, no marks? Set `mark_fit` to false.
5. If the result has `next_from`, call it again straight away with the same rules and `start_from` set to it, until it's gone. Add the numbers up.
6. **Tell them**: how many good, OK and bad, how many got each tag, and two or three names to check. Offer to change the rules and run it again.

If what they ask for could be read two ways, ask one short question before running. Otherwise go.

## What the marks do
- **Bad** people are never added to a campaign from now on. They stay on their lists, and drop out of Connected owners.
- People already in a campaign stay in it. When the result lists `bad_in_campaigns`, say so and offer to take them out (`campaign-people`, which asks first).
- A tag on its own stops nothing. It's for finding people with the Tags filter. To keep people out of campaigns, mark them Bad.
- **Blacklist** is for never contacting someone again, on any list. Don't offer it for a kind of business. They can do it from the Fit menu.
- Anyone the coach marked themselves keeps that mark. Tags still go on them.

## What NOT to do
- Do not guess what they count as a bad fit.
- Do not add a tag they didn't ask for or agree to.
- Do not say who got marked from memory. Use the numbers and names in the result.
