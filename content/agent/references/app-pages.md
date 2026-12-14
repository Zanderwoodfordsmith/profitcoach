# Every page a coach can open

Written from the app's code by `scripts/ava-app-map.ts`; do not edit by hand (run the script again). **Bold** = exactly what is on screen. Some pages need a membership or a connection first; if a coach can't see something, say so and point them to Support.

- For the buttons, boxes and what must be connected on one page, call `page_details` with its path. Do this before naming any button.
- To give a button to a page or tab, call `link_to_page` with `path` set to a path below.

## Pages
- **Campaigns** `/coach/(get-calls)/campaigns`: Get Calls → Campaigns. Open the Campaigns tab to work with your LinkedIn campaigns that start conversations.
- **One campaign** `/coach/(get-calls)/campaigns/[id]`: Get Calls → Campaigns, then click a campaign. Run one outreach campaign: turn it on or off, see how it is doing, manage the people in it, and write its steps. Tabs: **Overview**, **Prospects**, **Steps**.
- **Pending connection requests** `/coach/(get-calls)/campaigns/invites`: Get Calls → Campaigns, then open the pending connection requests page (the link back reads "← Campaigns"). Withdraw old LinkedIn connection requests by hand or turn on auto-clean, so your new invites keep going out.
- **Contacts** `/coach/(get-calls)/contacts`: Get Calls → Contacts. Open the Contacts tab to see everyone you know or could reach.
- **Lead Magnets** `/coach/(get-calls)/lead-magnets`: Get Calls → Lead Magnets. Open the page that holds your BOSS Score and other pages people can sign up on.
- **One lead magnet** `/coach/(get-calls)/lead-magnets/[magnetId]`: Get Calls → Lead Magnets → open a lead magnet (for example BOSS Score). See who opted in, started and finished a lead magnet, share its public link, and edit the follow-up emails people get. Tabs: **Overview**, **People**, **Sequences**.
- **Classroom** `/coach/academy/classroom`: Academy → Classroom. Browse the training courses, see how far you are through each one, and open a lesson to start or carry on.
- **System** `/coach/academy/classroom/system`: Academy → Classroom → System (the map of your Get Calls and Win Clients system). See your whole client-getting system as a step-by-step map and open the lesson behind each step.
- **Weekly Focus** `/coach/academy/classroom/weekly-focus`: Academy → Classroom → This Week's Focus. Read this week's focus and action, listen to the audio and lesson, and look back at past weeks.
- **Weekly focus** `/coach/academy/classroom/weekly-focus/[weekId]`: Academy → Classroom → open a weekly focus. Read this week's focus (or a past week), see its action, listen to the audio, read the lesson, and jump to the related learning path.
- **The Resource Library** `/coach/academy/resources`: Academy → Resources. Browse, search and open every guide, sheet, deck and template for winning clients, running sessions and using the Profit System.
- **Resource page** `/coach/academy/resources/[page]`: Academy → Resources → open any resource. Read one resource page from the library, and copy, download or open its sheets, slides, files, videos and reading links.
- **Resources list** `/coach/academy/resources/list`: Academy → Resources → ← The Resource Library link leads to the main library; this older list is at the Resources list page. Browse or search the original list of Academy resource links, grouped by area and topic, and open any of them. Tabs: **Coach Delivery**.
- **Ava** `/coach/ava`: Not listed in the sidebar or section tabs. Open it from the page link /coach/ava. Opens the Ava assistant page, where the coach can chat with Ava.
- **My Blueprint** `/coach/blueprint`: My Blueprint in the sidebar (also reached from Get Calls and Win Clients tools menu). See where each page of your practice plan stands, what needs you, and open any page to answer questions or approve it. Tabs: **List**, **Board**.
- **One Blueprint page** `/coach/blueprint/[slug]`: My Blueprint → pick a page from the Blueprint contents. Read and fill in one page of your practice blueprint on its own, with the same content as in the full document.
- **Blueprint** `/coach/blueprint/blueprint`: My Blueprint → Blueprint. Read your whole practice blueprint as one document, see what BCA still needs from you, and jump to any chapter or page.
- **BOSS Score** `/coach/boss-pro`: Keep Clients → BOSS Score. Pick a client or prospect, score them across the BOSS grid together, and read their results and insights.
- **Call Practice** `/coach/call-practice`: Win Clients → Call Practice. Practise a sales call out loud with an AI owner, then get a score and a report.
- **Call practice report** `/coach/call-practice/[id]`: Win Clients → Call Practice, then open a past practice call from the list. See the score and feedback for one practice sales call, listen back to it, and start another try.
- **Calls** `/coach/calls`: Get Calls → Calls. See every booked sales call in a calendar or a list, change a call's status, add a call for a prospect, and manage your booking calendars. Tabs: **Calendar view** `/coach/calls`, **List view** `/coach/calls?tab=list`, **Calendar settings** `/coach/calls?tab=settings`.
- **Clients** `/coach/clients`: Keep Clients (sidebar) → Clients tab. See everyone you coach, plan client calls, see what needs doing, and add or edit clients.
- **Community** `/coach/community`: Academy → Community. Read the community feed, post, like and comment, and filter posts by category. Tabs: **Community** `/coach/community`, **Classroom**, **Calls**, **Resources**.
- **One community post** `/coach/community/[postSlug]`: Academy → Community, then open a post. Read a single community post and its feed on the Community page.
- **Calls calendar** `/coach/community/calls`: Academy → Calls. See upcoming and past community calls on a calendar or list, open one for details, and watch recordings. Tabs: **Upcoming**, **Previous calls**.
- **Members** `/coach/community/members`: Academy → Members (inside the Community area). Browse everyone in the Profit Coach community as a list or on a map, see who is online, and add your own location to the map. Tabs: **List** `/coach/community/members`, **Map** `/coach/community/members?view=map`.
- **Content** `/coach/content`: Get Calls → Content. Write, design, schedule and publish your LinkedIn posts, and see how they are doing. Tabs: **Compose** `/coach/content?tab=compose`, **Queue** `/coach/content?tab=queue`, **Calendar** `/coach/content?tab=calendar`, **Library** `/coach/content?tab=library`, **Insights** `/coach/content?tab=insights`, **Settings** `/coach/content?tab=settings`.
- **Conversations** `/coach/conversations`: Get Calls → Conversations. Read and reply to every message from LinkedIn, WhatsApp and email in one inbox, and start new conversations.
- **Income** `/coach/income`: This page is not in the sidebar or the section tabs. The sidebar names given don't include an Income item, so the coach would need a direct link to /coach/income. Log money you have received and see it totalled by client and by month. Tabs: **Income entries**, **Client × month**.
- **Membership** `/coach/membership`: Not in the sidebar. Open the Membership page at /coach/membership, for example from a membership link or reminder. See your current membership level and billing status, compare the Core, Premium and VIP levels, and join or switch to one.
- **Newsletter** `/coach/newsletters`: Get Calls → Newsletter. Write, edit, schedule and copy your newsletter issues, and read the ones already published on LinkedIn.
- **Pipeline** `/coach/pipeline`: Win Clients → Pipeline (the page heading says "Win Clients"). See everyone you are talking to and where they are up to, move them along, add or import prospects, and open one to work on it.
- **One prospect** `/coach/pipeline/[id]`: Win Clients → Pipeline, then click a prospect (also opens from Contacts, Campaigns or Conversations). See everything about one prospect in one place: their messages and details on the left, and their activity, calls and private notes on the right. Tabs: **Activity**, **Calls**, **Notes**.
- **Playbooks** `/coach/playbooks`: Keep Clients → Playbooks. Browse ready-made guides to share with your clients, each with your link already added, and open one to use it.
- **Scoreboard** `/coach/scoreboard`: Win Clients → Scoreboard. Set a monthly income target and see how many leads, calls and clients it takes, then type or drag numbers to try what-ifs.
- **Scripts** `/coach/scripts`: Win Clients → Scripts. Pick a script card to open the words to use in your talks with owners, from the first message to the close.
- **One script** `/coach/scripts/[script]`: Win Clients → Scripts → pick a script. Read one call script: see its overview, open each part, and fill in the gaps with the owner's details as you go.
- **Search** `/coach/search`: Search box at the top of the app (or go to /coach/search). Search lessons, videos, resources, community posts and people, or reopen things you looked at recently. Tabs: **Classroom** `/coach/search`, **Community** `/coach/search?tab=community`, **Members** `/coach/search?tab=members`.
- **Settings** `/coach/settings`: Click your profile or account menu → Settings (the page at /coach/settings). Edit your profile, connect your accounts, set how Ava alerts you, manage billing and see your ladder. Tabs: **Profile** `/coach/settings?tab=profile`, **Billing** `/coach/settings?tab=billing`, **My Ladder** `/coach/settings?tab=ladder`.
- **Client Simulator** `/coach/simulator`: Keep Clients → Client Simulator. Practise a hard client conversation out loud with an AI client, then get a score out of 50 and a report.
- **Simulator report** `/coach/simulator/[id]`: Keep Clients → Client Simulator, then open a past session under Your sessions. See the score and report for one practice call with an AI client, listen back, and choose what to do next.
- **Support** `/coach/support`: Support in the top bar or menu, at /coach/support. (Support is not one of the sidebar items listed; the page is reached from the Support link.). Chat with Zander and Pam about the app or your coaching, or look up short help answers. Tabs: **Chats** `/coach/support`, **Help** `/coach/support?tab=help`.
- **Toolkit** `/coach/toolkit`: Get Calls → Toolkit. Get your 90-day brochure, social post designs, print files and brand graphics with your name, photo and QR code, ready to download. Tabs: **Links**, **Brochure** `/coach/toolkit`, **Social media posts** `/coach/toolkit?view=social`, **LinkedIn, email and calls** `/coach/toolkit?view=linkedin`, **Print** `/coach/toolkit?view=print`, **Brand graphics** `/coach/toolkit?view=brand`.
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
