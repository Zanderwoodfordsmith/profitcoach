# Every page a coach can open

Written from the app's code by `scripts/ava-app-map.ts`; do not edit by hand (run the script again). **Bold** = exactly what is on screen. Some pages need a membership or a connection first; if a coach can't see something, say so and point them to Support.

- For the buttons, boxes and what must be connected on one page, call `page_details` with its path. Do this before naming any button.
- To give a button to a page or tab, call `link_to_page` with `path` set to a path below.

## Pages
- **Campaigns** `/coach/(get-calls)/campaigns`: Get Calls → Campaigns. Open the LinkedIn campaigns area, where a coach manages campaigns that start conversations.
- **One campaign** `/coach/(get-calls)/campaigns/[id]`: Get Calls → Campaigns, then click a campaign. Run one outreach campaign: switch it on or off, see how it is doing, manage the people in it, and write its steps. Tabs: **Overview**, **Prospects**, **Steps**.
- **Pending connection requests** `/coach/(get-calls)/campaigns/invites`: Get Calls → Campaigns, then open the pending connection requests page (the "← Campaigns" link on this page takes you back). Withdraw old pending LinkedIn connection requests, by hand or automatically, so new invites can keep going out.
- **Contacts** `/coach/(get-calls)/contacts`: Get Calls → Contacts. See everyone you know or could reach, in one place.
- **Lead Magnets** `/coach/(get-calls)/lead-magnets`: Get Calls → Content → Lead Magnets. Open your BOSS Score and other pages people can sign up on.
- **One lead magnet** `/coach/(get-calls)/lead-magnets/[magnetId]`: Content → Lead Magnets (from Get Calls → Content), then open a lead magnet such as the BOSS Score. See who opted in, started and finished one lead magnet, share its link, and edit the follow-up emails. Tabs: **Overview**, **People**, **Sequences**.
- **Classroom** `/coach/academy/classroom`: Academy → Classroom. Browse the Classroom courses, see your progress on each, and open a course, the Portfolio System map or the Vault.
- **System** `/coach/academy/classroom/system`: Academy → Classroom → System (open the Classroom, then the lead flow map). See the whole path from finding ideal clients to keeping clients on one map, and open the lesson behind each step.
- **Weekly Focus** `/coach/academy/classroom/weekly-focus`: Academy → Classroom → This Week's Focus. Read this week's focus, do its action, and look back at past weeks' focuses.
- **Weekly Focus (one week)** `/coach/academy/classroom/weekly-focus/[weekId]`: Academy → Classroom → open the weekly focus card, or pick a week from Past weeks. Read one week's focus, see its action for the week, listen to the audio and read the lesson, then open the related learning path.
- **The Resource Library** `/coach/academy/resources`: Academy → Resources. Browse, search and open every guide, sheet, deck and template for winning clients, running sessions and using the Profit System.
- **One resource page** `/coach/academy/resources/[page]`: Academy → Resources → pick a page. Read one resource page in the library, and copy its sheets and slides, download its files, or watch its videos.
- **Resources list** `/coach/academy/resources/list`: Academy → Resources → ← The Resource Library link, which opens the older link list. Browse and search the Academy's resource links, grouped by area, and open any of them in a new tab. Tabs: **Coach Delivery**, **Profit System**.
- **Ava** `/coach/ava`: Not in the sidebar tabs listed; open it at the Ava page (/coach/ava) in the coach area. Chat with Ava, the assistant that helps you find things and use the app.
- **My Blueprint** `/coach/blueprint`: My Blueprint in the sidebar. See your practice plan page by page, check where each page stands, and open any page to answer questions or review what BCA built.
- **One Blueprint page** `/coach/blueprint/[slug]`: My Blueprint → pick a page from the contents or the blueprint's page list. Read one page of your practice blueprint on its own and fill in or edit its sections.
- **Whole Blueprint** `/coach/blueprint/blueprint`: My Blueprint, then the whole-document view of your Practice Blueprint. Read your whole Practice Blueprint as one document: a cover, a contents list, then every chapter in order.
- **BOSS Score (Boss Pro)** `/coach/boss-pro`: Keep Clients → BOSS Score. Pick a client or prospect, or add a new person, and score their business together on the BOSS grid to see charts, insights and focus areas.
- **Call Practice** `/coach/call-practice`: Win Clients → Call Practice. Practise a sales call out loud with an AI business owner, then get a score and a report.
- **Call report** `/coach/call-practice/[id]`: Win Clients → Call Practice → open a past practice call. Read the score and feedback for one practice sales call, replay the recording, and start another practice.
- **Calls** `/coach/calls`: Get Calls → Calls. See every booked sales call in a calendar or list, add a call, mark how it went, and manage your booking calendars. Tabs: **Calendar view** `/coach/calls`, **List view** `/coach/calls?tab=list`, **Calendar settings** `/coach/calls?tab=settings`.
- **Clients** `/coach/clients`: Keep Clients → Clients. See everyone you coach, their next call, 90-day plan and BOSS Score, add clients, and plan client calls.
- **Community** `/coach/community`: Academy → Community. Read the community feed, filter posts, open a post to read and join in, and write your own post to share wins or ask questions. Tabs: **Community** `/coach/community`, **Classroom**, **Calls**, **Resources**.
- **One community post** `/coach/community/[postSlug]`: Academy → Community, then open a post. Open a single post from the community feed to read it.
- **Calls (Academy calendar)** `/coach/community/calls`: Academy → Calls. See the community's scheduled calls and events on a calendar or list, open one for details, and watch recordings of past calls. Tabs: **Upcoming**, **Previous calls**.
- **Members** `/coach/community/members`: Academy → Members (inside the Community area). Browse everyone in the Profit Coach community as a list or on a map, see who is online, and add your own location to the map. Tabs: **List** `/coach/community/members`, **Map** `/coach/community/members?view=map`.
- **Posts** `/coach/content`: Get Calls → Content → Posts. Write, design, schedule and publish your LinkedIn posts, and see how each one performs. Tabs: **Compose**, **Queue**, **Calendar**, **Library**, **Insights**.
- **Content** `/coach/content-hub`: Get Calls → Content. Pick what to work on: your posts, your newsletter, your lead magnets or your toolkit.
- **Conversations** `/coach/conversations`: Get Calls → Conversations. Read and answer every reply from LinkedIn, WhatsApp and email in one inbox.
- **Income** `/coach/income`: This page isn't in the sidebar or the section tabs. The code gives no link to it, so check how the coach was sent here before giving directions. Log money you have received and see it add up by client and by month. Tabs: **Income entries**, **Client × month**.
- **Membership** `/coach/membership`: Open the Membership page at /coach/membership. The sidebar list does not show a Membership item, so coaches usually arrive from a link or a billing message. See your membership level and billing status, compare Core, Premium and VIP, and join or switch a level.
- **Newsletter** `/coach/newsletters`: Get Calls → Content → Newsletter. Write, edit and schedule your newsletter issues, and read the ones already published on LinkedIn.
- **Win Clients (Pipeline)** `/coach/pipeline`: Win Clients → Pipeline. See everyone you are talking to and where they are up to, add or import prospects, and open one to follow up.
- **One prospect** `/coach/pipeline/[id]`: Win Clients → Pipeline, then click a person. You can also open someone from Get Calls → Contacts, Campaigns or Conversations. See one prospect's messages, details, activity, calls and notes in one place, and reply to them. Tabs: **Activity**, **Calls**, **Notes**.
- **Playbooks** `/coach/playbooks`: Keep Clients → Playbooks. Browse ready-made guides to share with clients, with your own link added automatically, and open any one. Tabs: **Clients**, **BOSS Score**, **Playbooks** `/coach/playbooks`, **Profit Levers**, **Client Simulator**.
- **Scoreboard** `/coach/scoreboard`: Win Clients → Scoreboard. Pick an income target a month and see how many leads, calls and clients it takes, then change any number to see what happens.
- **Scripts** `/coach/scripts`: Win Clients → Scripts. Browse every script for your conversations with owners, from first message to the close, and open one to use it.
- **One script** `/coach/scripts/[script]`: Win Clients → Scripts → pick a script. Read one sales call script, part by part, and fill in the gaps (like the owner's name) as you go.
- **Search** `/coach/search`: Open Search from the search box or icon in the app header, or go to the Search page directly (/coach/search). Search lessons, videos, resources, community posts and members, or reopen things you looked at recently. Tabs: **Classroom** `/coach/search`, **Community** `/coach/search?tab=community`, **Members** `/coach/search?tab=members`.
- **Settings** `/coach/settings`: Click your profile or account area, then Settings (opens at /coach/settings). Update your profile and account details, connect your email, calendar and social accounts, set up Ava's reply alerts, manage billing and view your ladder. Tabs: **Profile** `/coach/settings?tab=profile`, **Billing** `/coach/settings?tab=billing`, **My Ladder** `/coach/settings?tab=ladder`.
- **Client Simulator** `/coach/simulator`: Keep Clients → Client Simulator. Practise a hard client conversation out loud with an AI client, then get a score out of 50 and a report.
- **Session report** `/coach/simulator/[id]`: Keep Clients → Client Simulator → open a past session under Your sessions (or finish a practice call). Read your score and report after a practice call, listen back to it, and choose what to do next.
- **Support** `/coach/support`: Open Support from the app menu (/coach/support). It is not one of the Get Calls, Win Clients or Keep Clients tabs. Chat with Zander and Pam (BCA) about the app or your coaching, and search the Help centre for quick answers. Tabs: **Chats** `/coach/support`, **Help** `/coach/support?tab=help`.
- **Toolkit** `/coach/toolkit`: Get Calls → Content → Toolkit, then pick the Brochure tab (or other tabs below). The Links tab opens a separate page. Get your ready-made brochure, social posts, print files and brand graphics with your name, photo and QR code, then print or download them. Tabs: **Links**, **Brochure** `/coach/toolkit`, **Social media posts** `/coach/toolkit?view=social`, **LinkedIn, email and calls** `/coach/toolkit?view=linkedin`, **Print** `/coach/toolkit?view=print`, **Brand graphics** `/coach/toolkit?view=brand`.
- **Links** `/coach/toolkit/links`: Get Calls → Content → Toolkit → Links. Copy or send your scorecard, booking, profile and custom links, and tag links to see where people come from. Tabs: **Links** `/coach/toolkit/links`, **Brochure**, **Social media posts**, **LinkedIn, email and calls**, **Print**, **Brand graphics**.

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
  - Your offer in three lengths
  - The offer
  - Price and terms: **Price and terms**
  - The destination: **They get more of**, **They get less of**
  - What you help with: **What you help with**, **First result they can point to**
  - Guarantee: **Guarantee**
