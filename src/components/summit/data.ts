/**
 * John McCarthy's site (Summit Business, roadmap job 328), built on the Beyondlean design. It lives at
 * theprofitcoach.com/summit until it moves to his own domain.
 */
export const SITE_BASE = "/summit";
/** Every "Book a Constraint Call" button goes to the offer page, which has the calendar on it. */
export const BOOK_HREF = `${SITE_BASE}/constraint-call`;
/** John's booking calendar, shown on the offer page. */
export const BOOKING = { slug: "john-mccarthy", calendar: "discovery" };
/** Length of his Constraint Call calendar (coach_calendars "discovery"). */
export const CALL_MINUTES = 15;
export const SCORE_HREF = "/score/john-mccarthy";
export const PHONE = "07825 371263";
export const PHONE_HREF = "tel:+447825371263";
export const WHATSAPP_HREF = "https://wa.me/447825371263";
export const EMAIL = "john@summitbusinesses.com";
export const LINKEDIN = "https://www.linkedin.com/in/johnmccarthysummit";

/** John's path for the About timeline; each note comes from his About page or Blueprint. */
export const CAREER = [
  { year: "1987", role: "Physical Training Instructor", place: "British Army Reserves", note: "15 years of training soldiers, with parachuting, mountaineering and white water on exercise." },
  { year: "1993", role: "Sports Development Manager", place: "Redditch Borough Council", note: "Coaching people to perform when it counts." },
  { year: "2001", role: "Business development", place: "Healthcare companies", note: "14 years launching products worth millions of pounds." },
  { year: "2013", role: "Director", place: "NHS", note: "Led a team of 50+ people running £5m of services." },
  { year: "2014", role: "Leadership coach", place: "Teams and owners", note: "Helped owners get their teams pulling the same way." },
  { year: "2021", role: "Founder", place: "Summit Business Ltd", note: "100+ owners helped to grow profit and win back their time." },
];

export const EXAMPLE_AREA_SCORES = [6.2, 5.4, 7.1, 4.9, 6.8, 5.6, 6.3, 6.9, 5.2, 6.5];
export const EXAMPLE_TOTAL = 62;

export const FOR = [
  "You own an established UK business, usually turning over £1m or more",
  "You work long hours, but the profit doesn't show it",
  "Every big decision still lands on you",
  "You make decisions and act on them",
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
