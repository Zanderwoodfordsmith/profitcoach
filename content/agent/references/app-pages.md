# Every page a coach can open

Written from the app's code by `scripts/ava-app-map.ts`; do not edit by hand (run the script again). **Bold** = exactly what is on screen. Some pages need a membership or a connection first; if a coach can't see something, say so and point them to Support.

- For the buttons, boxes and what must be connected on one page, call `page_details` with its path. Do this before naming any button.
- To give a button to a page or tab, call `link_to_page` with `path` set to a path below.

## Pages
- **Campaigns** `/coach/(get-calls)/campaigns`: Get Calls → Campaigns. Open the Campaigns tab to work with your LinkedIn campaigns that start conversations.
- **One campaign** `/coach/(get-calls)/campaigns/[id]`: Get Calls → Campaigns, then click a campaign. Run one outreach campaign: switch it on or off, see how it is doing, manage the people in it, and write its steps. Tabs: **Overview**, **Prospects**, **Steps**.
- **Pending connection requests** `/coach/(get-calls)/campaigns/invites`: Get Calls → Campaigns, then the ← Campaigns link's sibling page for pending invites (open Pending connection requests from the Campaigns page). See your waiting LinkedIn connection requests and withdraw the oldest ones, by hand or automatically, so new invites keep going out.
- **Contacts** `/coach/(get-calls)/contacts`: Get Calls → Contacts. See everyone you know or could reach, in one list.
- **Lead Magnets** `/coach/(get-calls)/lead-magnets`: Get Calls → Lead Magnets. Open your BOSS Score and other pages people can sign up on.
- **One lead magnet** `/coach/(get-calls)/lead-magnets/[magnetId]`: Get Calls → Lead Magnets, then open a lead magnet (for example the BOSS Score). See who opted in, started and finished one lead magnet, share its link, and edit the follow-up emails sent to people. Tabs: **Overview**, **People**, **Sequences**.
- **Classroom** `/coach/academy/classroom`: Academy → Classroom. Browse the Classroom courses, see how far you have got in each, and open a course, the Portfolio System map or the Vault.
- **System** `/coach/academy/classroom/system`: Academy → Classroom → System (the lead flow map; use the Classroom link at the top left to go back). See the whole lead-to-client flow as one map, open the lesson behind each step, and try how many people you need at each stage to win the clients you want.
- **Weekly Focus** `/coach/academy/classroom/weekly-focus`: Academy → Classroom → this week's focus (the Weekly Focus card). Read this week's focus and action, listen to the audio, and open the matching learning path, or look back at past weeks.
- **Weekly Focus** `/coach/academy/classroom/weekly-focus/[weekId]`: Academy → Classroom → open a Weekly Focus week. Read this week's focus (or a past week), listen to the audio, read the lesson, and jump to the related learning path.
- **The Resource Library** `/coach/academy/resources`: Academy → Resources. Browse, search and open every guide, sheet, deck and template for winning clients, running sessions and using the Profit System.
- **One resource page** `/coach/academy/resources/[page]`: Academy → Resources → open any resource page. Read one resource page, copy its sheets or slides, download its files, and move to the next or previous page.
- **Resources list** `/coach/academy/resources/list`: Academy → Resources, then the "← The Resource Library" link goes back; this older link list is reached from the Resource Library page. Browse and search the original list of Academy resource links, grouped by area, and open any of them in a new tab. Tabs: **Coach Delivery**, **Profit System**.
- **Ava** `/coach/ava`: The sidebar doesn't list Ava by name in the names given, so the path is /coach/ava. Open the Ava page, where the coach can ask Ava for help.
- **My Blueprint** `/coach/blueprint`: My Blueprint in the sidebar (Your practice plan, built from your answers). See your Blueprint overview: the setup checklist, each page of your practice plan with its status and chat, and open any page from here.
- **One Blueprint page** `/coach/blueprint/[slug]`: My Blueprint, then pick a page from the Blueprint contents. Read one page of your practice plan on its own, fill in what we ask you, and open the guides linked from it.
- **Practice Blueprint (whole document)** `/coach/blueprint/blueprint`: My Blueprint → the whole blueprint page. Read your whole practice blueprint as one document, see what BCA still needs from you, and jump to any chapter or page.
- **BOSS Score** `/coach/boss-pro`: Keep Clients → BOSS Score. Pick a client or prospect, score them across the BOSS grid, and review their charts and insights.
- **Call Practice** `/coach/call-practice`: Win Clients → Call Practice. Practise a sales call out loud with an AI business owner, then get a score and a report.
- **Call practice report** `/coach/call-practice/[id]`: Win Clients → Call Practice, then open one of your practice calls from the list. See the score and feedback for one practice sales call, play the recording back, and start another go.
- **Calls** `/coach/calls`: Get Calls → Calls. See every booked sales call in a calendar or a list, add a call for a prospect, mark how a call went, and set up your booking calendars. Tabs: **Calendar view** `/coach/calls`, **List view** `/coach/calls?tab=list`, **Calendar settings** `/coach/calls?tab=settings`.
- **Keep Clients** `/coach/clients`: Keep Clients in the sidebar (Clients tab). See everyone you coach with their price and join date, add or edit clients, and open their BOSS Score.
- **Community** `/coach/community`: Academy → Community. Read posts, wins and questions from other coaches, and write your own post. Tabs: **Community** `/coach/community`, **Classroom**, **Calendar**, **Resources**.
- **One community post** `/coach/community/[postSlug]`: Academy → Community, then click a post in the feed. Read a single community post; the page itself shows nothing, the feed from the Community page is displayed around it.
- **Calendar** `/coach/community/calendar`: Academy → Calendar. See upcoming and past community events and calls, open one for details, join its link or watch the recording. Tabs: **Upcoming**, **Previous calls**.
- **Members** `/coach/community/members`: Academy → Community → Members. Browse everyone in the Profit Coach community, see who is online, and view them as a list or on a map. Tabs: **List** `/coach/community/members`, **Map** `/coach/community/members?view=map`, **Members** `/coach/community/members`, **Online** `/coach/community/members?filter=online`, **Admins** `/coach/community/members?filter=admins`.
- **Content** `/coach/content`: Get Calls → Content. Write, design, schedule and publish your LinkedIn posts, and see how they are doing. Tabs: **Compose** `/coach/content?tab=compose`, **Queue** `/coach/content?tab=queue`, **Calendar** `/coach/content?tab=calendar`, **Library** `/coach/content?tab=library`, **Insights** `/coach/content?tab=insights`, **Settings** `/coach/content?tab=settings`.
- **Conversations** `/coach/conversations`: Get Calls → Conversations. Read and answer every LinkedIn, WhatsApp and email reply in one inbox, and start new conversations.
- **Income** `/coach/income`: This page is not in the sidebar or the section tabs, and the code shows no link to it. A coach would need to open /coach/income directly. Log money you have received and see totals by client and month. Tabs: **Income entries**, **Client × month**.
- **Membership** `/coach/membership`: Not in the sidebar. Coaches reach it through membership links or prompts, at the page /coach/membership. See your membership level and billing status, compare the Core, Premium and VIP levels, and join or switch a level.
- **Newsletter** `/coach/newsletters`: Get Calls → Newsletter. Write, edit and schedule your newsletter issues, and read the ones already published on LinkedIn.
- **Pipeline** `/coach/pipeline`: Win Clients → Pipeline (in the sidebar, Win Clients opens the Pipeline page). See everyone you are talking to and where they are up to, add prospects, and keep track of who to follow up next. Tabs: **Pipeline view**, **List view**.
- **One prospect** `/coach/pipeline/[id]`: Win Clients → Pipeline, then click a person's name (the Win Clients tabs stay at the top). You can also arrive from a Campaigns, Conversations or Contacts list. See one prospect's messages, details, activity, calls and private notes, and reply to them from one page. Tabs: **Activity**, **Calls**, **Notes**.
- **Playbooks** `/coach/playbooks`: Keep Clients → Playbooks. Browse ready-made guides to share with your clients, each with your link added for you. Tabs: **Clients**, **BOSS Score**, **Playbooks** `/coach/playbooks`, **Profit Levers**, **Client Simulator**.
- **Scoreboard** `/coach/scoreboard`: Win Clients → Scoreboard. Set an income target and see how many leads, calls and clients it takes, then type or drag numbers to see what changes.
- **Scripts** `/coach/scripts`: Win Clients → Scripts. Browse every script for your talks with owners, from first message to the close, and open one to use it.
- **One script** `/coach/scripts/[script]`: Win Clients → Scripts → pick a script. Read one sales-call script part by part, fill in the blanks for the person you are speaking to, and copy messages to send.
- **Search** `/coach/search`: Search box at the top of the app (or open /coach/search); not in the sidebar list. Search lessons, videos, resources, community posts and members, or reopen things you looked at recently. Tabs: **Classroom** `/coach/search`, **Community** `/coach/search?tab=community`, **Members** `/coach/search?tab=members`.
- **Settings** `/coach/settings`: Click your profile or account area, then Settings (page at /coach/settings). Update your profile, connect your accounts, set Ava's alerts, manage billing and see your ladder. Tabs: **Profile** `/coach/settings?tab=profile`, **Billing** `/coach/settings?tab=billing`, **My Ladder** `/coach/settings?tab=ladder`.
- **Client Simulator** `/coach/simulator`: Keep Clients → Client Simulator. Practise a hard client conversation out loud with an AI client, then get a score out of 50 and a report.
- **Session report** `/coach/simulator/[id]`: Keep Clients → Client Simulator → open a past session from Your sessions (or finish a practice call). Read the score and feedback from one practice call with an AI client, listen back, and choose what to do next.
- **Support** `/coach/support`: Support is not in the sidebar lists given. Coaches reach it from the app's Support link, or from the "Start a chat" and "Support chats" links in Help answers, at /coach/support. Chat with Zander and Pam, or look up short answers in the Help centre. Tabs: **Chats** `/coach/support`, **Help** `/coach/support?tab=help`.
- **Toolkit** `/coach/toolkit`: Get Calls → Toolkit (then pick the Brochure tab, or any other Toolkit tab). Get your 90-day brochure, post templates, banners and print files with your name, photo and QR code, ready to download or print. Tabs: **Links**, **Brochure** `/coach/toolkit`, **Social media posts** `/coach/toolkit?view=social`, **LinkedIn, email and calls** `/coach/toolkit?view=linkedin`, **Print** `/coach/toolkit?view=print`, **Brand graphics** `/coach/toolkit?view=brand`.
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
  - How you sound
  - Your monthly income goal: **Your monthly income goal**
  - Can you market yourself openly?: **Can you market yourself openly?**
  - Business and contact: **Phone**, **Email**, **Time zone**, **Address**, **Address line 2**, **Town or city**, **Postcode**, **Country**, **Birthday**
  - Website and socials: **Website**
  - When you take calls: **Hours**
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
  - The walkthrough
  - Pain points
- **LinkedIn Profile** (`/coach/blueprint/linkedin`)
  - Your profile today: **LinkedIn**, **Headline**, **About**
  - Your profile
- **Prospect lists** (`/coach/blueprint/lists`)
- **Campaigns** (`/coach/blueprint/campaigns`)
  - **Connect**: New owners from your lists. A connection request with a short note, then a few follow-ups. It runs by itself. You answer the replies.
  - **VIP**: Owners you already know, tagged VIP. A personal message to each one, never a connection request. Ava drafts each message. You send it yourself, with a voice note.
  - **Referral**: People who know the owners you want to meet, tagged Introducer. A personal note, then you ask who they know. You tag who to ask. Ava drafts the note.
  - **Interested**: Starts when someone says yes, does the BOSS Score or misses a call. You get an alert and Ava drafts your reply, so you can offer a call fast.
- **Content** (`/coach/blueprint/content`)
  - Newsletter: **How often**, **Name**, **Positioning**, **Who it's for**, **Call to action**
  - Posts
  - Newsletter
  - Cover
  - Inbox
  - Post
  - InMail
  - Article
  - Analogy
  - KPIs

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
  - Your bio
- **Personalised Pitch** (`/coach/blueprint/sales`)
  - Your personalised pitch
