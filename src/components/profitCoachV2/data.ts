/**
 * The Profit Coach main site, V2: the live site's words in the Summit / Beyondlean design. A preview at /v2,
 * beside the live site at / (public/site-v4), until Zander picks.
 */
export const SITE_BASE = "/v2";
export const SCORE_HREF = "/score";
export const COACHES_HREF = "/directory";
export const SYSTEM_HREF = `${SITE_BASE}/profit-system`;
export const STORY_HREF = `${SITE_BASE}/our-story`;
export const PLAYBOOKS_HREF = "/playbooks";
export const BLOG_HREF = "/blog";
export const LOGIN_HREF = "/login";
export const BCA_HREF = "https://www.businesscoachacademy.com";
export const PRIVACY_HREF = "https://go.theprofitcoach.com/privacy-policy";
export const TERMS_HREF = "https://go.theprofitcoach.com/terms-and-conditions";

/** The free frameworks the live site gives away (print pack PDFs). */
export const FRAMEWORKS = [
  { title: "The 50 playbooks map", href: "/site-v4/assets/downloads/50-playbooks-map.pdf" },
  { title: "The Profit System in nine steps", href: "/site-v4/assets/downloads/profit-system-9-steps.pdf" },
  { title: "The BOSS Scorecard", href: "/site-v4/assets/downloads/boss-scorecard-a4.pdf" },
  { title: "Old way, new way", href: "/site-v4/assets/downloads/old-way-new-way.pdf" },
];

/** Pam and Zander's story for the Our story timeline; every line comes from the live Our story page. */
export const CAREER = [
  { year: "Age 17", role: "Pam's first business", place: "Built on hard work", note: "Enthusiasm, a hard work ethic and nothing else." },
  { year: "1999", role: "Five businesses", place: "Stuck at Level 2", note: "A great team and money in the bank, and every part of it ran on her." },
  { year: "2000", role: "Overwork caught up", place: "Paralysed, then hospital", note: "Three years learning to walk again." },
  { year: "Age 46", role: "Rebuilt and sold", place: "From £70,000 of debt", note: "Everything rebuilt within five years, then sold." },
  { year: "Zander", role: "Grew up inside it", place: "Olympic coaching", note: "Coached Olympic athletes, then 22,000 entrepreneurs and coaches." },
  { year: "Today", role: "The Profit System", place: "250+ coaches trained", note: "The coaches Pam wishes she'd had." },
];

/** Coaches on the live home page, with the one line it gives each. */
export const COACHES = [
  { name: "Pam Woodford", line: "45+ years building, selling and coaching businesses", photo: "/profit-coach-v2/coaches/pam.webp" },
  { name: "Spencer Thomas", line: "40 years in STEM service and manufacturing", photo: "/profit-coach-v2/coaches/spencer-thomas.webp" },
  { name: "Rolando Vilarreal", line: "40 years as an owner and director", photo: "/profit-coach-v2/coaches/rolvi.webp" },
  { name: "Anne Melling", line: "25+ years in HVAC-R and building services", photo: "/profit-coach-v2/coaches/anne.webp" },
  { name: "Graham Withe", line: "Former agency founder and growth operator", photo: "/profit-coach-v2/coaches/grahamwithe.webp" },
  { name: "Amer Fasihi", line: "30+ years in health and life sciences", photo: "/profit-coach-v2/coaches/fasihi-advisors.webp" },
  { name: "Hilary McNair", line: "Retail and consumer goods owners", photo: "/profit-coach-v2/coaches/hilarymcnair.webp" },
  { name: "Will Walsh", line: "Founder and CEO. Tech growth and fundraising", photo: "/profit-coach-v2/coaches/will.webp" },
  { name: "Allison Hogg", line: "Former pharma general manager", photo: "/profit-coach-v2/coaches/allison-hogg.webp" },
  { name: "Daniel Oosthuizen", line: "IT services firms, start-up to £20M", photo: "/profit-coach-v2/coaches/daniel-oosthuizen.webp" },
  { name: "Ian Finney", line: "Leaders, owners and high-impact teams", photo: "/profit-coach-v2/coaches/ian-finney.webp" },
  { name: "Daniel Andersen-Tuffnell", line: "Scaling owner-led businesses", photo: "/profit-coach-v2/coaches/dan.webp" },
  { name: "Nick Summers", line: "Leadership adviser to owners", photo: "/profit-coach-v2/coaches/nicksummers.webp" },
  { name: "Yair Emanuel", line: "CEO, Derby Ingredients", photo: "/profit-coach-v2/coaches/yair.webp" },
  { name: "Emlyn Evans", line: "Farming and family businesses", photo: "/profit-coach-v2/coaches/emlynevans.webp" },
];

/** What the 90-day plan gives you (step 2 on The Profit System). */
export const PLAN_POINTS = [
  { title: "Your score and level", text: "Where the business stands, out of 100." },
  { title: "Your three biggest gaps", text: "The areas holding the rest back, named plainly." },
  { title: "The fixes, in order", text: "What to work on first, and what can wait." },
  { title: "A playbook for each", text: "So you always know what to do next." },
];

export const EXAMPLE_AREA_SCORES = [6.2, 5.4, 7.1, 4.9, 6.8, 5.6, 6.3, 6.9, 5.2, 6.5];
export const EXAMPLE_TOTAL = 62;
