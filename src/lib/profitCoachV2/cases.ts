import { getCaseStudy as beyondleanStudy } from "@/lib/beyondlean/content";
import { getCaseStudy as pamStudy } from "@/lib/pamSite/content";
import { getCaseStudy as summitStudy } from "@/lib/summit/content";

/**
 * Real results from Profit Coaches' own sites, for the main site V2. Each card links to the full case study on
 * the coach's site. Picked for owner-led businesses with before-and-after numbers, strongest first.
 */
const PICKS = [
  { site: "summit", slug: "barristers-chambers-10x-profit", coach: "John McCarthy" },
  { site: "pam", slug: "hart-plumbing-profit", coach: "Pam Woodford" },
  { site: "summit", slug: "solicitors-operating-profit", coach: "John McCarthy" },
  { site: "pam", slug: "construction-firm-doubled", coach: "Pam Woodford" },
  { site: "beyondlean", slug: "uk-snack-maker-packing-lines", coach: "Paul Swift" },
  { site: "summit", slug: "clinic-profit-doubled", coach: "John McCarthy" },
  { site: "pam", slug: "hobson-porter-loss-to-break-even", coach: "Pam Woodford" },
  { site: "summit", slug: "legal-firm-600k-profit-found", coach: "John McCarthy" },
] as const;

const SITES = {
  summit: { base: "/summit/case-studies", get: summitStudy },
  pam: { base: "/pam-site/case-studies", get: pamStudy },
  beyondlean: { base: "/beyondlean/case-studies", get: beyondleanStudy },
} as const;

export type CoachCase = {
  href: string;
  title: string;
  sector: string;
  summary: string;
  photo: string;
  coach: string;
};

export function getCoachCases(): CoachCase[] {
  return PICKS.flatMap(({ site, slug, coach }) => {
    const study = SITES[site].get(slug);
    if (!study) return [];
    return [
      {
        href: `${SITES[site].base}/${slug}`,
        title: study.title,
        sector: study.sector.split(":")[0],
        summary: study.summary,
        photo: study.photo,
        coach,
      },
    ];
  });
}
