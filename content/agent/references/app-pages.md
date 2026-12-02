# Every page a coach can open

Written from the app's code by `scripts/ava-app-map.ts`; do not edit by hand (run the script again). **Bold** = exactly what is on screen. Some pages need a membership or a connection first; if a coach can't see something, say so and point them to Support.

- For the buttons, boxes and what must be connected on one page, call `page_details` with its path. Do this before naming any button.
- To give a button to a page or tab, call `link_to_page` with `path` set to a path below.

## Pages
- **Campaigns** `/coach/(get-calls)/campaigns`: Get Calls → Campaigns. Open the Campaigns tab to work with your LinkedIn campaigns that start conversations.
- **One campaign** `/coach/(get-calls)/campaigns/[id]`: Get Calls → Campaigns, then click a campaign. Run, edit and watch one outreach campaign: turn it on or off, write its steps, add people and see how it is doing. Tabs: **Overview**, **Prospects**, **Steps**.
- **Pending connection requests** `/coach/(get-calls)/campaigns/invites`: Get Calls → Campaigns → ← Campaigns link leads back; reach this page from the Campaigns page (pending invites). See your waiting LinkedIn connection requests and withdraw the oldest ones, by hand or automatically, so new invites keep going out.
- **Contacts** `/coach/(get-calls)/contacts`: Get Calls → Contacts. See everyone you know or could reach, as the starting point for getting calls.
- **Lead Magnets** `/coach/(get-calls)/lead-magnets`: Get Calls → Lead Magnets. Open your BOSS Score and other pages people can sign up on.
- **One lead magnet** `/coach/(get-calls)/lead-magnets/[magnetId]`: Get Calls → Lead Magnets, then open a lead magnet such as the BOSS Score. See who opted in, started and finished one lead magnet, share its link, and edit the follow-up messages sent to those people. Tabs: **Overview**, **People**, **Sequences**.
- **Classroom** `/coach/academy/classroom`: Academy → Classroom. Browse the training courses, see how far you are through each one, and open any lesson, the Portfolio System map or the Vault.
- **System** `/coach/academy/classroom/system`: Academy → Classroom → System (use the Classroom page, then open the system map). See the whole Get Calls to Keep Clients system as one map, open the matching lesson for any step, and test how many prospects you need for your target number of new clients.
- **Weekly Focus** `/coach/academy/classroom/weekly-focus`: Academy → Classroom → This Week's Focus. Read and listen to this week's focus, see the action to take, and open the matching learning path or browse past weeks.
- **Weekly Focus** `/coach/academy/classroom/weekly-focus/[weekId]`: Academy → Classroom → open a Weekly Focus week. Read this week's focus (or a past week), see the action to take, listen to the audio and read the lesson, then jump to the related learning path.
- **Resources** `/coach/academy/resources`: Academy → Resources. Browse, search and open every guide, sheet, deck and template in The Resource Library.
- **One resource page** `/coach/academy/resources/[page]`: Academy → Resources → open any resource page. Read one resource page from the library, and copy, download or open its sheets, slides, files, videos and reading links.
- **Resources list** `/coach/academy/resources/list`: Academy → Resources → ← The Resource Library link goes back; this list is the original link list reached from the Resource Library. Browse or search the Academy's resource links, grouped by area, and open any of them in a new tab.
- **Ava** `/coach/ava`: Not in the sidebar or section tabs. A coach opens it at the Ava page (/coach/ava). The coach opens the Ava page to chat with Ava, the assistant that helps with questions about the app.
- **My Blueprint** `/coach/blueprint`: My Blueprint in the sidebar. See your Blueprint overview: the pages that make up your practice plan, where each one stands, and what is waiting on you.
- **One Blueprint page** `/coach/blueprint/[slug]`: My Blueprint → pick a page from the contents list. Read and fill in one page of your practice plan on its own, such as About you, instead of the whole document.
- **Blueprint** `/coach/blueprint/blueprint`: My Blueprint, then the whole Blueprint document. Read your whole Practice Blueprint as one document, see what BCA still needs from you, and jump to any chapter or page.
- **BOSS Score** `/coach/boss-pro`: Keep Clients → BOSS Score. Pick a client or prospect, score them together on the BOSS grid, and read the charts and insights that result.
- **Call Practice** `/coach/call-practice`: Win Clients → Call Practice. Practise a sales call out loud with an AI owner, then get a score and a report.
- **Call practice report** `/coach/call-practice/[id]`: Win Clients → Call Practice, then open a past practice call from the list. See the score and report for one practice sales call, with notes on what worked, what to try instead, and a playback of the call.
- **Calls** `/coach/calls`: Get Calls → Calls. See every booked sales call in a calendar or a list, add a call for a prospect, mark how each call went, and set up your booking calendars. Tabs: **Calendar view** `/coach/calls`, **List view** `/coach/calls?tab=list`, **Calendar settings** `/coach/calls?tab=settings`.
- **Keep Clients** `/coach/clients`: Keep Clients in the sidebar (opens the Clients tab). See everyone you coach with their price and join date, add or edit clients, and open their BOSS Score.
- **Community** `/coach/community`: Academy → Community. Read posts from other coaches, share wins and questions, and open a post to like and comment. Tabs: **Community** `/coach/community`, **Classroom**, **Calendar**, **Resources**.
- **One community post** `/coach/community/[postSlug]`: Academy → Community, then click a post in the feed. The coach reads a single community post, which opens inside the Community feed.
- **Calendar** `/coach/community/calendar`: Academy → Calendar. See community events and calls on a calendar or list, open one for details, join the link, or watch a recording. Tabs: **Upcoming**, **Previous calls**.
- **Members** `/coach/community/members`: Academy → Community → Members. Browse everyone in the Profit Coach community as a list or on a map, see who is online, and add your own location to the map. Tabs: **Members** `/coach/community/members`, **Online** `/coach/community/members?filter=online`, **Admins** `/coach/community/members?filter=admins`, **List** `/coach/community/members`, **Map** `/coach/community/members?view=map`.
- **Content** `/coach/content`: Get Calls → Content. Write, schedule and publish your LinkedIn posts, and see how they land. Tabs: **Compose**, **Queue**, **Calendar**, **Library**, **Insights**, **Settings**.
- **Conversations** `/coach/conversations`: Get Calls → Conversations. Read and answer every LinkedIn, WhatsApp and email message from your prospects in one inbox.
- **Income** `/coach/income`: This page is not in the sidebar or the section tab rows. It has no menu link in the names given, so a coach would open it from /coach/income. Log money you have received and see your income totals by client and month. Tabs: **Income entries**, **Client × month**.
- **Membership** `/coach/membership`: Open /coach/membership. The sidebar names given have no Membership item, so it is reached by a link or button (for example a membership prompt) rather than a sidebar entry. See your current membership level and billing status, compare Core, Premium and VIP, and join or switch a level.
- **Newsletter** `/coach/newsletters`: Get Calls → Newsletter. Write, edit and organise your newsletter issues, and see the ones already published on LinkedIn.
- **Pipeline** `/coach/pipeline`: Win Clients → Pipeline. See everyone you are talking to and where they are up to, then add, import, sort and follow up prospects. Tabs: **Pipeline view**, **List view**.
- **One prospect** `/coach/pipeline/[id]`: Win Clients → Pipeline, then click a prospect. See and work on one prospect: message them, edit their details, tag them, add them to campaigns, add private notes and book calls. Tabs: **Activity**, **Calls**, **Notes**.
- **Playbooks** `/coach/playbooks`: Keep Clients → Playbooks. Browse ready-made guides to share with clients, each with your own link added, and open any one.
- **Scoreboard** `/coach/scoreboard`: Win Clients → Scoreboard. Set an income target and see how many messages, calls and clients it takes, then change any number to see what happens.
- **Scripts** `/coach/scripts`: Win Clients → Scripts. Browse every script for your talks with owners, from first message to the close, and open one to use it.
- **One script** `/coach/scripts/[script]`: Win Clients → Scripts → pick a script. Read one sales-call script part by part, filling in names and details as you go.
- **Search** `/coach/search`: Open Search from the search box or search icon in the app (page /coach/search). It is not one of the sidebar items. Search lessons, videos, community posts and people, or jump back to things you opened recently. Tabs: **Classroom** `/coach/search`, **Community** `/coach/search?tab=community`, **Members** `/coach/search?tab=members`.
- **Settings** `/coach/settings`: Click your profile or account menu, then Settings (page at /coach/settings). It is not one of the main sidebar items. Edit your profile, connect your accounts, set how Ava alerts you, manage billing and see your ladder. Tabs: **Profile** `/coach/settings?tab=profile`, **Billing** `/coach/settings?tab=billing`, **My Ladder** `/coach/settings?tab=ladder`.
- **Client Simulator** `/coach/simulator`: Keep Clients → Client Simulator. Practise a hard client conversation out loud with an AI client, then get a score out of 50 and a report.
- **One session report** `/coach/simulator/[id]`: Keep Clients → Client Simulator → open a past session from Your sessions. Read the score and report for one practice session with an AI client, then talk it through, practise again, share it or replay a moment.
- **Support** `/coach/support`: Support (reached from the app's Support link; Chats tab by default). Chat with Zander and Pam, or search the Help centre for quick answers. Tabs: **Chats** `/coach/support`, **Help** `/coach/support?tab=help`.
- **Toolkit** `/coach/toolkit`: Get Calls → Toolkit. Get your 90-day brochure and ready-made posts, banners and print files with your name, photo and QR code, then download them. Tabs: **Links**, **Brochure** `/coach/toolkit`, **Social media posts** `/coach/toolkit?view=social`, **LinkedIn, email and calls** `/coach/toolkit?view=linkedin`, **Print** `/coach/toolkit?view=print`, **Brand graphics** `/coach/toolkit?view=brand`.
- **Toolkit: Links** `/coach/toolkit/links`: Get Calls → Toolkit → Links. Copy or send your public links (scorecards, booking pages, reports, profiles and your own links) and make tagged links that show where people came from. Tabs: **Links** `/coach/toolkit/links`, **Brochure**, **Social media posts**, **LinkedIn, email and calls**, **Print**, **Brand graphics**.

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
  - Connection campaign
  - Existing connections
  - Reactivation campaign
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
