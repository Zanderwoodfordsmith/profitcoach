# Every page a coach can open

Written from the app's code by `scripts/ava-app-map.ts`; do not edit by hand (run the script again). **Bold** = exactly what is on screen. Some pages need a membership or a connection first; if a coach can't see something, say so and point them to Support.

- For the buttons, boxes and what must be connected on one page, call `page_details` with its path. Do this before naming any button.
- To give a button to a page or tab, call `link_to_page` with `path` set to a path below.

## Pages
- **Campaigns** `/coach/(get-calls)/campaigns`: Get Calls → Campaigns. Coach opens the Campaigns tab, which lists the LinkedIn campaigns that start conversations.
- **One campaign** `/coach/(get-calls)/campaigns/[id]`: Get Calls → Campaigns, then click a campaign. Coach sets up, switches on and tracks one outreach campaign: its steps, its people and how it is doing. Tabs: **Overview**, **Prospects**, **Steps**.
- **Pending connection requests** `/coach/(get-calls)/campaigns/invites`: Get Calls → Campaigns → ← Campaigns link is the way back; open it from the Campaigns page. See your waiting LinkedIn connection requests and withdraw the oldest ones, by hand or automatically, so new invites keep going out.
- **Contacts** `/coach/(get-calls)/contacts`: Get Calls → Contacts. See everyone you know or could reach, in one list.
- **Lead Magnets** `/coach/(get-calls)/lead-magnets`: Get Calls → Lead Magnets. Coach opens the Lead Magnets tab to see their BOSS Score and other pages people can sign up on.
- **One lead magnet** `/coach/(get-calls)/lead-magnets/[magnetId]`: Get Calls → Lead Magnets → open a lead magnet (e.g. the BOSS Score). See who opted in, started and finished one lead magnet, share its public link, and edit the follow-up emails. Tabs: **Overview**, **People**, **Sequences**.
- **Classroom** `/coach/academy/classroom`: Academy → Classroom. Browse the training courses, see how far you are through each, and open the Portfolio System map or the optional Vault.
- **System** `/coach/academy/classroom/system`: Academy → Classroom → System (open the Classroom, then the system map). Explore a one-page map of the whole Get Calls to Keep Clients system, open lessons from it, and test how many people you need to win new clients.
- **Weekly Focus** `/coach/academy/classroom/weekly-focus`: Academy → Classroom → This Week's Focus (opens the Weekly Focus page from the Classroom). Read this week's focus, listen to it, do the weekly action, and look back at past weeks.
- **Weekly Focus** `/coach/academy/classroom/weekly-focus/[weekId]`: Academy → Classroom → open a week's Weekly Focus card (or a past week from the Past weeks list). Read the focus and action for one week, listen to the audio and lesson, and jump to the related learning path.
- **Resource Library** `/coach/academy/resources`: Academy → Resources. Browse, search and open every guide, sheet, deck and template for winning clients, running sessions and using the Profit System.
- **One resource** `/coach/academy/resources/[page]`: Academy → Resources, then open any resource page. Read one resource page from the library and use its sheets, slides, files, videos or reading links.
- **Resources list** `/coach/academy/resources/list`: Academy → Resources → ← The Resource Library (opens the older link list). Browse or search the Academy's resource links, grouped by area and topic, and open any of them in a new tab. Tabs: **Area switch**.
- **Ava** `/coach/ava`: Open Ava from the app's Ava assistant link; it has no sidebar item of its own in the navigation list. Chat with Ava, the assistant that answers questions about where things are and how to use the app.
- **My Blueprint** `/coach/blueprint`: My Blueprint in the sidebar. See where each page of your practice plan stands, and open any page to answer questions, check what BCA has built and sign it off.
- **One Blueprint page** `/coach/blueprint/[slug]`: My Blueprint → pick a page from the Contents list (or a link in the blueprint). Read one page of your practice blueprint on its own, with the same content as the full document.
- **Practice Blueprint (whole document)** `/coach/blueprint/blueprint`: My Blueprint → Blueprint. Read your whole practice blueprint as one document: a cover, a contents list, then every chapter written from what you told us.
- **BOSS Score** `/coach/boss-pro`: Keep Clients → BOSS Score. Pick a client or prospect, score them across the BOSS grid, and review their results, charts and insights.
- **Call Practice** `/coach/call-practice`: Win Clients → Call Practice. Practise a sales call out loud with an AI business owner, then get a score and a report.
- **Call practice report** `/coach/call-practice/[id]`: Win Clients → Call Practice → open a past practice call. See the score and feedback for one practice sales call, replay the recording, and start another practice.
- **Calls** `/coach/calls`: Get Calls → Calls. See every booked sales call in a calendar or a list, add a call for a prospect, mark how each call went, and manage your booking calendars. Tabs: **Calendar view** `/coach/calls`, **List view** `/coach/calls?tab=list`, **Calendar settings** `/coach/calls?tab=settings`.
- **Keep Clients** `/coach/clients`: Keep Clients in the sidebar, then the Clients tab. See everyone you coach with their BOSS Score, how long they have been a client and their price, and add new clients one at a time or many at once.
- **Community** `/coach/community`: Academy → Community. Read posts from other coaches, share wins, ask questions, and write your own posts. Tabs: **Community** `/coach/community`, **Classroom**, **Calls**, **Resources**.
- **Community post** `/coach/community/[postSlug]`: Academy → Community, then open a post. Read one community post; the page itself shows nothing and the post is displayed by the shared Community feed around it.
- **Academy Calls calendar** `/coach/community/calls`: Academy → Calls. See upcoming and past community calls on a calendar or list, open one for details, and watch recordings. Tabs: **Upcoming**, **Previous calls**.
- **Members** `/coach/community/members`: Academy → Community → Members (or click the Members, Online or Admins numbers in the Community side panel). Browse everyone in the Profit Coach community, see who is online, and view or update your own spot on the members map. Tabs: **Members** `/coach/community/members`, **Online** `/coach/community/members?filter=online`, **Admins** `/coach/community/members?filter=admins`.
- **Content** `/coach/content`: Get Calls → Content. Write, schedule and publish LinkedIn posts, and see how your posts and newsletter issues are doing. Tabs: **Compose**, **Queue**, **Calendar**, **Library**, **Insights**, **Settings**.
- **Conversations** `/coach/conversations`: Get Calls → Conversations. Read and reply to messages from LinkedIn, WhatsApp and email in one inbox, and start new conversations.
- **Income** `/coach/income`: This page is not in the sidebar or the section tabs. The code shows no link to it, so a coach would need the direct address /coach/income. Log money you have received and see it totalled by client and by month. Tabs: **Income entries**, **Client × month**.
- **Membership** `/coach/membership`: There is no sidebar item for it. Coaches reach it from a membership link or message, or by going to the Membership page directly. See your current membership level and billing status, compare Core, Premium and VIP, and join or switch level.
- **Newsletter** `/coach/newsletters`: Get Calls → Newsletter. Write, edit and track your newsletter issues, and copy them across to LinkedIn.
- **Pipeline** `/coach/pipeline`: Win Clients (sidebar) → Pipeline, or Prospects in the sidebar. See everyone you are talking to and where they are up to, add prospects, and move them through your pipeline. Tabs: **Pipeline view**, **List view**.
- **One prospect** `/coach/pipeline/[id]`: Win Clients → Pipeline, then click a person's name. Also opens from Contacts, Campaigns or Conversations. See one prospect's details and message history, write to them, and keep notes, calls and campaigns for them in one place. Tabs: **Activity**, **Calls**, **Notes**.
- **Playbooks** `/coach/playbooks`: Keep Clients → Playbooks. Browse ready-made guides to share with your clients, each with your link added, and open one to see it.
- **Scoreboard** `/coach/scoreboard`: Win Clients → Scoreboard. Pick monthly income targets, type your own numbers and see how many leads, calls and clients it takes, with drag-to-try what-ifs.
- **Scripts** `/coach/scripts`: Win Clients → Scripts. Browse every script for your talks with owners, from first message to the close, and open one to use it.
- **One script** `/coach/scripts/[script]`: Win Clients → Scripts → pick a script. Read one sales-call script: see its overview, open each part, fill in the gaps, and read the tips behind it.
- **Search** `/coach/search`: Search box at the top of the app (or press the search shortcut); the page opens at /coach/search. Search lessons, videos, posts and people, or pick up something you opened recently. Tabs: **Classroom** `/coach/search`, **Community** `/coach/search?tab=community`, **Members** `/coach/search?tab=members`.
- **Settings** `/coach/settings`: Click your profile or account area in the app to open Settings (there is no main sidebar item named Settings in the list). It opens on the Profile tab. Edit your profile, connect your accounts, set Ava's reply alerts, manage billing, and see your ladder. Tabs: **Profile** `/coach/settings?tab=profile`, **Billing** `/coach/settings?tab=billing`, **My Ladder** `/coach/settings?tab=ladder`.
- **Client Simulator** `/coach/simulator`: Keep Clients → Client Simulator. Practise a hard client conversation out loud with an AI client, then get a score out of 50 and a report.
- **Session report** `/coach/simulator/[id]`: Keep Clients → Client Simulator → open a past session from Your sessions (or finish a practice call). Read the score and feedback for one practice call with an AI client, replay the recording, and choose what to do next.
- **Support** `/coach/support`: Support in the app menu (opens at /coach/support). Chat with Pam and Zander, or look up short answers in the Help centre. Tabs: **Chats** `/coach/support`, **Help** `/coach/support?tab=help`.
- **Toolkit** `/coach/toolkit`: Get Calls → Toolkit, then the Brochure tab (the Toolkit tab opens on it). Print your 90-day programme brochure and download ready-made posts, banners, print files and brand graphics with your name, photo and QR code. Tabs: **Links**, **Brochure** `/coach/toolkit`, **Social media posts** `/coach/toolkit?view=social`, **LinkedIn, email and calls** `/coach/toolkit?view=linkedin`, **Print** `/coach/toolkit?view=print`, **Brand graphics** `/coach/toolkit?view=brand`.
- **Links** `/coach/toolkit/links`: Get Calls → Toolkit → Links. Copy or send your public links (scorecards, booking pages, reports, profiles and your own links) so an owner can start with you in one click. Tabs: **Links** `/coach/toolkit/links`, **Brochure**, **Social media posts**, **LinkedIn, email and calls**, **Print**, **Brand graphics**.

## My Blueprint: every page, section and box
Sidebar → **My Blueprint**. Groups, then pages (with their path), then sections and the boxes in each. Groups marked (coach fills in) are the coach's job; BCA writes the rest.

### Start Here (coach fills in)
- **Overview** (`/coach/blueprint`)
- **About You** (`/coach/blueprint/about`)
  - Your career: **Your career**, **Roles**, **Industries and companies**
  - Commercial achievements: **Results**
  - What owners come to you for: **What owners come to you for**
  - What makes you different: **What makes you different**
  - Problems repeatedly solved: **Problems**
  - Where you have credibility: **Where you have credibility**
  - Who you will not take: **Who you will not take**
  - How you want to be known: **How you want to be known**
  - The kind of coach you are: **The kind of coach you are**
  - Phrases you use, and anything else: **Phrases you use, and anything else**
  - Hobbies and sports: **Hobbies and sports**
  - A story you would share: **A story you would share**
  - Favourite book and film: **Favourite book**, **Favourite film**
  - Your monthly income goal: **Your monthly income goal**
  - Can you market yourself openly?: **Can you market yourself openly?**
  - Business and contact: **Phone**, **Email**, **Time zone**, **Address**, **Address line 2**, **Town or city**, **Postcode**, **Country**, **Birthday**
  - Website and socials: **Website**
  - Anything else we should know: **Anything else we should know**

### Get Calls
- **Your Ideal Client** (`/coach/blueprint/market`)
  - Market options
  - Who they are: **Who they are**
  - What they are going through: **Less of**, **More of**
  - In their words: **What they say and think**, **Words to avoid**
  - What makes them act: **The moment they act**, **Objections**
  - Why you: **Why you**
  - Who goes on your list: **What their business does**, **How big**, **Where**, **Job titles**, **Leave out**
  - Pain points
- **LinkedIn Profile** (`/coach/blueprint/linkedin`)
  - Your profile

### Win Clients
- **Your Offer** (`/coach/blueprint/offer`)
  - The destination: **They get more of**, **They get less of**
  - What you help with: **What you help with**, **First result they can point to**
  - Your method: **Name**, **The steps, in order**, **Where it came from**
  - How you deliver: **How you deliver**
  - Guarantee: **Guarantee**
  - Price and terms: **Price and terms**
  - The offer
  - Your offer in three lengths
