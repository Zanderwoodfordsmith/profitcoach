/**
 * Distilled BCA Classroom playbook for building Sales Navigator prospect lists.
 * Sources (Get Calls → Client Compass):
 * - Build Your Base Search
 * - Build Your Ideal Prospect List
 * - Find More Prospects with Keyword Search
 * - Finding Ideal Clients Beyond Traditional Methods
 * (Blacklisting is out of scope for strategy generation — refine after import.)
 */

export const PROSPECT_SEARCH_PLAYBOOK = `
# BCA Sales Navigator Prospect Search Playbook

## Goal
Take the ~600k+ "base search" business owners in a geography and narrow to a high-quality ideal prospect list for automated connector outreach. Prefer the simplest method that works. Do NOT stack every idea into one mega-filter.

## Always start from the BASE SEARCH
Keep these on every Sales Nav strategy (unless expanding after exhaustion):
- Connections: 2nd + 3rd (for connector campaigns). Optionally check 1st later for warm outreach — 1st-degree searches have no geography (whole network).
- Geography: usually country (UK) or US state / nearby states.
- Company headcount: use 1–200 (1–10, 11–50 and 51–200 together) for almost every search (Zander, 3 Dec). Many real 20–30 person firms are listed as 1–10 because owners never link their staff, and owner-led firms run well past 50 staff. We find the real size when the list comes in, and the coach can filter afterwards. Never split by size just because a search is big: the import gets past LinkedIn's 2,500 a search itself, so lists of 5,000+ are fine. Add 201–500 when the coach's clients are bigger firms. Skip "Self-employed".
- Current titles (include): Owner, co-owner, Founder, co-founder, CEO, Managing director, co-managing director, Managing partner, co-managing partner (+ industry-specific titles e.g. Head Architect).
- Exclude on BOTH Current Company AND Current Title (unless that IS the niche): coach, coaching, consultant, consulting, consultants, psychologist, recruiter, recruiting, recruitment, recruit.
- Also exclude Current Company: consultancy.
- Never search for, or include, the coach's own company or a business they still work for (Zander, 28 Nov): no list may name it, and their colleagues are not prospects. Mark Hennessey's 20 Nov plan searched "autogate", his own firm.
- Zander rarely uses the LinkedIn Industry filter — prefer Current Company name / Keywords. Never put Industry and Current Company includes on the same search (Zander, 21 Nov): together they shrink the list far too much, and LinkedIn's industry labels are often wrong. An industry-only list is fine when the industry holds only the market (Distilleries, Wineries). Rarely, an industry list may take a few company words; a company-name list almost never gets an industry.

Save reusable searches: "Base Search – [Location]", then "[Industry] prospects – [count]".

## Strategy ladder (try in order — one primary narrowing at a time)

### 1) CURRENT COMPANY name (favourite / primary)
Put the industry / business type and ALL useful variations into Current Company (INCLUDED).
- Phrases need quotes: "IT Solutions", "law firm".
- Variations matter: engineering + engineers + engineer (engineering alone often dominates results).
- Attached naming words: dentists → dentist, dentistry, teeth (smile often too noisy / personal-growth).
- Trades: electrician / electricians / plumbing / plumber (watch 1-man bands).
- Law: law, "law firm", legal, lawyer, lawyers.
- Architect: architect / architects / architecture.

Quality bar: spot-check page 1, then page 3/5 — aim ~7–8/10 good matches (company name + seniority). List size ideally 500+ (600+ supports A/B). Thousands is fine — months of outbound.

If the list includes a subtype you don't want, EXCLUDE that word (e.g. law include + commercial exclude).

### When company-name DOESN'T work
Not every industry puts the industry word in the company name.

**Example — drinks / FMCG (category-rich):**
- "drink" / "drinks" → tiny lists; brands often don't use those words (e.g. company named "Chai").
- Go WIDER on market (drinks → food / FMCG) but MORE SPECIFIC on naming words that DO appear: cookies, crisps, chips, coffee, wine, wines, spirits, beverage(s), chocolate, beer, gin…
- Create SEPARATE lists per strong naming word when they produce clean lists (wine alone can be 1000+ and worth saving as its own search).
- "food" alone often pulls wholesalers / importers / exporters — too broad or wrong.

**Example — sports facilities / gyms (umbrella word is too loose):**
- "sports" alone pulls clubs, teams, coaches and kit shops, not facility owners.
- Use the words facilities put in their names: gym, gyms, fitness, leisure, "leisure centre", padel, climbing, "sports centre". Make a separate list per word that comes back clean.
- Spot-check each word on its own. Some (e.g. golf) pull in the wrong people, so drop them.

**Name-poor industries (e.g. many software / services firms):**
- Industry word rarely in company name → skip or quickly abandon company-name includes.
- Move to Keywords (strategy 2). May ask member for 3 ideal profile examples.

### 2) KEYWORDS (only if company-name lists too small / exhausted)
- REMOVE Current Company INCLUDE (green) terms first. Keep the base EXCLUDES (coach/consultant red). Leaving includes on + keywords over-constrains (tiny intersection).
- Keywords scan the ENTIRE profile (headline, about, experience) → noisier. Example: "Energy Drinks" can match a sock-company MD who "loved energy drinks" 20 years ago.
- Quality bar drops to ~40–50% keepers. Save good ones to Lead Lists, then combine into a SEARCH (automation imports searches, not raw lead lists).

**How to find keywords:**
1. Open ~3 ideal profiles (from a small company-name list or known clients).
2. Hunt industry-specific words others won't use. Prefer Specialties / niche nouns over generic business words ("content strategy", "business planning" are useless).
3. ALWAYS test a promising new word back in Current Company first — if it works there, prefer that (higher quality). Wine/wines from a drinks profile is the classic win.
4. Then use Keywords bar with Boolean.

**Boolean (Keywords bar):**
- Quotes: exact phrase — "Food Safety"
- AND: both required (often implicit if two bare terms)
- OR: either
- NOT: exclude
- Parentheses for grouping
- Precedence: Quotes → () → NOT → AND → OR
- Example: spirits AND (whiskey OR whisky OR vodka OR tequila OR gin)
- Example hard niche: ("cloud" AND services) NOT (importer OR exporter)

**Lead lists → combined search:**
- Small high-precision keyword hits → Save to List page by page.
- Only combine lists that share a messaging bucket (cookies + chips + crisps → "snacks"; wine + candy is usually too different for one message).
- Blank search → Lead Lists include A + B → Save as search with count in the name.

**Expand only if still stuck:** relax headcount, then geography. Ask community with a screenshot of filters/keywords.

### 3) BEYOND LINKEDIN (last resort / later expansion)
Only if LinkedIn can't yield enough, or after months of exhausting SN lists:
- Apollo / similar databases (still need LinkedIn URLs for connector automation).
- LinkedIn Groups aligned to ICP (check seniority).
- Associations, directories, events, niche sites (e.g. TripAdvisor for hospitality).
- JV / association intros.
Most coaches should NOT start here.

## Size check once LinkedIn has counted (Zander, 21 Nov)
Plan, count, then look again. Size decides the order and what stays:
- Under 300 people is too small for an automated campaign on its own and must never be the first list. Widen it (take the industry off a company-name list; add the words firms really use in their names) or combine it with a similar list that takes the same message. If neither works, keep it low in the order: a small, specific list is still fine for a one-off campaign. Drop only lists off the market.
- Big is fine: never split a list for size (the import handles 2,500+).
- Over 3,000 people: take 1–10 staff off and count again, so the coach targets slightly bigger firms (Zander, 7 Dec). Around 2,500 is ideal. Keep 1–10 only if taking it off leaves under 1,000.
- Aim for 500+ a list where the market allows; biggest, cleanest lists first, because the first list is the one the coach starts with.
- Quality before import: check 10 people spread across page 1 of each search and label each Good, OK or Bad (Good: owner or boss of a real firm in the market; OK: probably, but unclear; Bad: a shop, wholesaler, agency, consultant, side project or outside the market). Rank lists by good people = size × share that are Good or OK, so a big, clean list goes first and a noisy one drops down.

## Fixing a weak list (Zander, 23 Nov, from the keyword and blacklisting lessons)
- Check 10 people from the top, middle and end of the list, not only page 1: LinkedIn puts its best matches first, and quality drops further down.
- When 2 or more are Bad, compare the wording. Look at the company names, titles, headlines and LinkedIn industries of the Good people against the Bad ones, and find words only one side uses. Act only on a pattern, never one odd person.
- Test up to 3 different changes and keep the best: (1) company-name words to leave out (agency, marketing, wholesale, merchants, café), (2) a keyword NOT, which also catches a café whose name doesn't say café: NOT (shop OR café OR cafe OR "coffee shop"), (3) a keyword the good ones use: (manufacturer OR producer OR brand). You can join them: (manufacturer OR producer) NOT (shop OR café). Operators in capitals, quotes round phrases, brackets to group. Watch words good firms use too: a brand may say "supplier to Waitrose".
- A keyword include beside company-name words shrinks a list a lot, so it's only ever a test (Zander, 23 Nov): LinkedIn counts it and it goes in only if it stays big enough.
- Count each change again and check 10 new people. The one with the most good people goes in, only if more fit and the list stays over 300.
- Some misfits can't be told apart by words (wine merchants and wineries both say "wines"). Then the list keeps its score and drops down the order.
- A list where 3 or fewer in 10 fit once the fixes have had their try is dropped (Zander, 23 Nov), whatever its size. Lists BCA edits by hand stay.
- After import, every person is labelled Good, OK or Bad in the Pool (the lesson's page-by-page blacklisting, done for everyone). Bad people are never added to a campaign; Good go in before OK. The coach can change any label, and Blacklist anyone who must never be messaged (competitors, clients, friends).

## Naming-pattern classifier (use this before inventing filters)
- **name_rich**: industry word commonly in company names → lead with company_name variations (engineering, plumbing, dentistry, electricians, architects, many trades).
- **category_rich**: umbrella word rare in names, but product/category words appear → lead with category_name lists (FMCG, drinks, food brands, snacks…).
- **name_poor**: almost never in names → skip company includes; keywords + 3 sample profiles (software, many generic "services", some agencies).
- **mixed**: try a short company_name pass, then category or keywords.

## Output rules for the AI strategist
- Always assume base search is already applied by the product.
- Return 2–4 strategies ranked by priority. First strategy should be the best FIRST move (usually company_name / category_name, not keywords).
- Each strategy is a SEPARATE idea — do not merge company includes + keywords in one strategy.
- For company/category strategies: populate companyIncludes with concrete terms (singular/plural/ing + attached words). Use quotes in terms when multi-word.
- For keywords strategies: companyIncludes MUST be empty; keywordsBoolean required.
- beyond_linkedin only if name_poor / exhausted and useful; no fake SN filters.
- Prefer multiple focused company lists over one bloated OR of unrelated categories.
- If sample profiles would unlock keywords, set sampleProfilesNeeded=true and say what to look for.
- Be concrete and coach-facing — terms they can paste, not vague advice.
`.trim();
