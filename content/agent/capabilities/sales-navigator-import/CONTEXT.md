---
id: sales-navigator-import
title: Import from Sales Navigator
summary: Turn targeting into a Sales Navigator search, then import the people into a new list.
tools: [get_blueprint_targeting, build_sales_nav_search, preview_sales_nav_search, start_sales_nav_import, check_import]
references: [code:prospect-search-playbook, agent/references/list-kpis.md]
modes: [admin, coach]
---

# Import from Sales Navigator

## What this is
Build a Sales Navigator people search from plain-English criteria (or use a search URL they paste), then import the results into a new list in the coach's pool. Imports run through the coach's own LinkedIn account.

## Inputs
| Need | Default | Ask when |
|---|---|---|
| Location | The coach's country (usually United Kingdom) | Always confirm. US: ask for the state or states. |
| Industry or business type | From the blueprint if there is one | Not known |
| Size of company | 1 to 200 in one search: many owners never link their staff on LinkedIn, so company sizes are often wrong. Up to 500 when their clients are bigger firms. Never Self-employed. Their own connections: every size, see below | They mention bigger or smaller firms |
| Connection degree | 2nd and 3rd (for connector campaigns) | They want their own connections (1st) |
| How many people | 2,500 (a bigger list has more open and active profiles) | Offer 1,000, 2,500 or "all" |
| List name | "Sales Nav · <industry> · <location>" | Never, just tell them |

If they paste a `linkedin.com/sales/search/people` URL, pass it to `preview_sales_nav_search` instead of building one. Use the cleaned link it returns.

## The process
1. If you have not already, call `get_blueprint_targeting`. Suggest the narrowing from what they help with. Company-name words in Current Company come first, with variations (engineering, engineers, engineer). One idea per search. Keywords only when company names do not work. The playbook is the ladder.
2. Build the search with `build_sales_nav_search`, or take the link they pasted. The base search (owner and founder titles, coach and consultant exclusions) is applied when you build.
3. Call `preview_sales_nav_search`. Tell them the number it reports ("about 2,400 people on your account"). If it cleaned the link, say what it changed in one sentence: a session id or someone else's saved search makes Sales Navigator show an empty page. If the link cannot be imported (a company search, a lead list, or a link with no filters), explain that and either ask for a people-search link or build the search from their criteria.
4. A count over 2,500 is fine. The import reads one company size at a time, and splits any size that is still over 2,500 by years at the company, then years in the role. Never split a list by size yourself. Only a saved search stops at its first 2,500: ask them to paste the search itself.
5. Show the criteria in a short list. They can open the cleaned link and spot-check (aim for 8 out of 10 good matches).
6. When they are happy, call `start_sales_nav_import` with the cleaned URL and the suggested list name (they can rename it). It asks for confirmation. It uses their LinkedIn account, and takes a few minutes. Only one import runs at a time. If one is already running, ask whether to start this one when it finishes (suggest this) or cancel the other one, and pass their answer as `if_running`.
7. After it is confirmed, use `check_import` when they ask how it is going. When it finishes, the people are on the new list, ready for a campaign.

## Their own connections (1st degree)
LinkedIn never says how big a company is. We only know because we search one size at a time, so people brought in any other way show as "not known" on size.
- Build it with `degrees` ["1"] and nothing else. It uses the base job titles, every company size from self-employed to 10,001+, no location, and leaves nobody out. Do not pick sizes yourself.
- Import everyone (`max_people` 0). It reads the owners, not every connection.
- It must run on the coach's own Sales Navigator. Zander's would bring in his connections. If they have none, say so and stop.
- When a coach's connections are first brought in at launch, this runs by itself straight after. Do not start it again.
- Some will still have no size: LinkedIn has no company linked to their job. Say "not known", never guess.

## What NOT to do
- Do not stack company names and keywords in one search. The playbook explains why.
- Do not use the Industry filter. Company names and keywords work better.
- Do not guess the result count. Use the number from `preview_sales_nav_search`, and say it is the count on their Sales Navigator.
- Do not cancel a running import unless they chose that. The people it has found so far are kept, but it won't find the rest.
- Do not import a link that preview said cannot be imported. Fix it or build a new search.
