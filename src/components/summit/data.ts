/**
 * John McCarthy's site (Summit Business, roadmap job 328), built on the Beyondlean design. Set NEXT_PUBLIC_SUMMIT_DOMAIN
 * (e.g. "summitbusinesses.com") at the switch-over and it's served at that domain's root (next.config.ts); until
 * then it lives at theprofitcoach.com/summit.
 */
export const SUMMIT_DOMAIN = process.env.NEXT_PUBLIC_SUMMIT_DOMAIN ?? "";
/** Where the site's pages start: "" on John's domain, "/summit" on theprofitcoach.com. */
export const SITE_BASE = SUMMIT_DOMAIN ? "" : "/summit";
/** Every "Book a Constraint Call" button goes to the offer page, which has the calendar on it. */
export const BOOK_HREF = `${SITE_BASE}/constraint-call`;
/** John's booking calendar, shown on the offer page. */
export const BOOKING = { slug: "john-mccarthy", calendar: "discovery" };
/** Length of his Constraint Call calendar (coach_calendars "discovery"). */
export const CALL_MINUTES = 15;
/** The BOSS Score lives on theprofitcoach.com, so on John's domain the link goes there in full. */
export const SCORE_HREF = SUMMIT_DOMAIN ? "https://www.theprofitcoach.com/score/john-mccarthy" : "/score/john-mccarthy";
export const PHONE = "07825 371263";
export const PHONE_HREF = "tel:+447825371263";
export const WHATSAPP_HREF = "https://wa.me/447825371263";
export const EMAIL = "john@summitbusinesses.com";
export const LINKEDIN = "https://www.linkedin.com/in/johnmccarthysummit";

/** John's path for the About timeline, in his own words (his website edits doc, ticket 858, Dec 2026). */
export const CAREER = [
  { year: "1987", role: "Physical Training Instructor", place: "British Army Reserves", note: "15 years of training soldiers in military skills, weapons, fitness and adventure training." },
  { year: "1988", role: "Royal Marines Assessment", place: "Commando Training Centre Royal Marines", note: "Serious back injury prevented completion of the selection course (RM OSC)." },
  { year: "1989", role: "Security Guard Instructor", place: "Maseru Security, Lesotho", note: "Trained security guards at the US Embassy and oversaw security construction projects." },
  { year: "1993", role: "Sports Development Manager", place: "Redditch Borough Council", note: "8 years developing performance programmes and coaching athletes and sports teams." },
  { year: "2001", role: "Business Development Director", place: "Healthcare companies", note: "14 years launching products worth millions of pounds, developing strategies, training executives and sales teams." },
  { year: "2013", role: "Commissioning Director", place: "NHS", note: "Led 50+ people across 8 teams, running and improving £5m of regional healthcare services." },
  { year: "2014", role: "Founder", place: "Business & Leadership Coach", note: "7 years supporting business owners to increase profit, improve cash flow, scale and exit their businesses." },
  { year: "2021", role: "Founder", place: "Profit Growth Specialist", note: "100+ owners helped grow profits and scale their businesses using the P.R.O.F.I.T. System." },
];

export const EXAMPLE_AREA_SCORES = [6.2, 5.4, 7.1, 4.9, 6.8, 5.6, 6.3, 6.9, 5.2, 6.5];
export const EXAMPLE_TOTAL = 62;

export const FOR = [
  "You own an established UK business, usually turning over £1m or more",
  "You want to take your business to the next level but aren't sure how",
  "You need a more profitable, sustainable and valuable business",
  "You want a business that can run without you and is easy to exit",
  "You work long hours, but the growth or profit doesn't show it",
  "You want a proven system that grows profit while you work fewer hours",
];

export const NOT_FOR = [
  "You want someone to tell you what you want to hear",
  "You're looking for excuses rather than answers",
  "You aren't ready to change how you work yourself",
];

/** How a Constraint Call goes. */
export const CALL_AGENDA = [
  { title: "Where your business is now", text: "Your score, your profit and your hours." },
  { title: "Where you want it to be", text: "The profit, the time and the business you want." },
  { title: "What's holding it back", text: "The one thing that sets the pace for the rest." },
  { title: "What to do next", text: "One to three things, whether we work together or not." },
];

/** John's guarantee, in his words (ticket 858): on the home page and in the "How soon will I see a return?" answer. */
export const GUARANTEE =
  "If we decide to work together beyond the initial Constraint Call, I guarantee that the additional gross profit will exceed your investment in the programme within the first six months. If it doesn't, I'll refund the difference.";
export const GUARANTEE_ASK =
  "All I ask is that you attend our agreed coaching sessions, implement the actions we agree on and follow the guidance provided.";
