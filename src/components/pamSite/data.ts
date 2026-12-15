/**
 * Pam Woodford's site (roadmap job 425), built on the Summit / Beyondlean design. A local preview at
 * /pam-site, beside her live one-page site at /pam, until Zander picks.
 */
export const SITE_BASE = "/pam-site";
/** Every "Book a Constraint Call" button goes to the offer page, which has the calendar on it. */
export const BOOK_HREF = `${SITE_BASE}/constraint-call`;
/** Pam's booking calendar, shown on the offer page. */
export const BOOKING = { slug: "pam", calendar: "discovery" };
/** Length of her Constraint Call calendar (coach_calendars "discovery"). */
export const CALL_MINUTES = 15;
export const SCORE_HREF = "/score/pam";
export const PHONE = "07540 888016";
export const PHONE_HREF = "tel:+447540888016";
export const WHATSAPP_HREF = "https://wa.me/447540888016";
export const EMAIL = "pam@businesscoachacademy.com";
export const LINKEDIN = "https://www.linkedin.com/in/theprofitcoach";

/** Pam's path for the About timeline; each note comes from her Blueprint or the Our story page. */
export const CAREER = [
  { year: "Age 17", role: "First business", place: "Built on hard work", note: "Enthusiasm, a hard work ethic and nothing else." },
  { year: "1999", role: "Five businesses", place: "A great team", note: "Money in the bank, and every part of it ran on her." },
  { year: "2000", role: "Overwork caught up", place: "Paralysed, then hospital", note: "Three years learning to walk again." },
  { year: "Age 46", role: "Rebuilt and sold", place: "From £70,000 of debt", note: "Everything rebuilt within five years, then sold." },
  { year: "2015", role: "World No.1 business coach", place: "Four years running", note: "Ranked first in the world from 2015 to 2018." },
  { year: "Today", role: "Co-founder", place: "Business Coach Academy", note: "Built with her son Zander. 250+ coaches trained in the Profit System." },
];

export const EXAMPLE_AREA_SCORES = [6.2, 5.4, 7.1, 4.9, 6.8, 5.6, 6.3, 6.9, 5.2, 6.5];
export const EXAMPLE_TOTAL = 62;

export const FOR = [
  "You own a construction or trades business with a team, usually turning over £1m or more",
  "You put decent turnover through, but the bank account doesn't show it",
  "Every big decision still lands on you",
  "You make decisions and act on them",
];

export const NOT_FOR = [
  "You're just starting out",
  "You want someone to tell you what you want to hear",
  "You aren't ready to change how you work yourself",
];

/** How a Constraint Call goes. */
export const CALL_AGENDA = [
  { title: "Where your business is now", text: "Your score, your margin and your hours." },
  { title: "Where you want it to be", text: "The profit, the time and the business you want." },
  { title: "What's holding it back", text: "The one thing that sets the pace for the rest." },
  { title: "What to do next", text: "One to three things, whether we work together or not." },
];
