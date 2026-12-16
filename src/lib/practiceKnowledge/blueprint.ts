import { labelMissingField } from "./completeness";
import { BLUEPRINT_OUTPUTS, type BlueprintOutput } from "./outputs";
import { IDEAL_CLIENT_PATHS } from "./idealClient";
import { isFilledSourced } from "./sourced";
import type { PracticeKnowledgePayload, PracticeKnowledgeRow, Sourced } from "./types";

/**
 * The Practice Blueprint map: grouped by business area. Groups hold pages,
 * pages hold sections. The sidebar lists it, the admin map lists it, the AI
 * conversation asks for its open "From you" fields, and the Markdown export
 * walks it in order.
 *
 * The rule for what belongs here: what is true about this coach, what they
 * decided, and what BCA built from it. Anything the same for every coach
 * lives in the Classroom and is linked from the page (`learn`). Anything that
 * changes daily lives in the software and is linked from the section (`link`).
 */
export const SECTION_SOURCES = {
  imported: {
    label: "Imported",
    hint: "Pulled from LinkedIn or sign-up. The coach only checks it.",
  },
  from_you: {
    label: "Answer boxes",
    hint: "On About You the coach answers them. On every other page BCA fills them in, and the coach checks.",
  },
  we_build: {
    label: "Written by BCA",
    hint: "BCA writes it from the blueprint. The coach can edit it.",
  },
} as const;

export type SectionSource = keyof typeof SECTION_SOURCES;

type Group = Exclude<keyof PracticeKnowledgePayload, "review">;

export type FieldKind = "text" | "longtext" | "list" | "results" | "stories" | "enum" | "rows" | "career" | "chips";

/** One captured fact inside a section, stored at payload[group][key]. */
export type FieldSpec = {
  path: `${Group}.${string}`;
  label: string;
  kind: FieldKind;
  /** The section counts as open until every required field is filled. */
  required?: boolean;
  /** How the AI conversation asks for it. */
  ask?: string;
  /** Shown in the empty box so the coach can see what a good answer looks like. */
  example?: string;
  /** Shown in the empty box instead of the example, for things we import rather than ask. */
  placeholder?: string;
  /** Behind the info icon: why we ask, and where it is used. */
  help?: string;
  options?: { value: string; label: string }[];
  /** Selected in a dropdown when nothing is stored yet. */
  assume?: string;
  /**
   * A control that is not a text box: the same hours as Calls, WhatsApp
   * following the phone number, a detected time zone, a connected inbox, or an
   * on/off switch for a two-option answer (on is the first option).
   */
  /** A pounds amount: digits only, shown with £, stored like "£12,000". */
  money?: boolean;
  widget?: "phone" | "whatsapp" | "timezone" | "email" | "tone" | "style" | "switch" | "birthday";
  /** Only shown when another answer is one of these values, e.g. guarantee terms once there is a guarantee. */
  showIf?: { path: FieldSpec["path"]; in: string[] };
  /** Columns for a rows field. Each row stores these keys, plus an id. */
  columns?: { key: string; label: string; placeholder?: string }[];
  /** Sit half-width next to the other paired field. Uses a line list, not a box. */
  pair?: boolean;
  /** Quiet arrow on the label: more of goes up, less of goes down. */
  cue?: "more" | "less";
  /** A list as one box per line, with Add, instead of one box. */
  lines?: boolean;
  /** How many lines tall the box is at least, for answers we want people to write at length. */
  rows?: number;
  /** Chips: how many the coach can pick. */
  max?: number;
  /** Chips saved as lines in a text answer, for answers that were written as text. */
  joined?: boolean;
  /** Kept for the writers and filled from another answer on the page, so not shown. */
  hidden?: boolean;
};

/** Material a writer reads besides the coach's answers. The Decision Record always goes in. */
export type WriterSource = "linkedin" | "transcript" | "preread" | "library";

/**
 * A writer's contract: the coach's answers and the other material it reads.
 * Only these reach its prompt, so the flow map and "what is missing" stay true.
 */
export type SectionUses = {
  fields: FieldSpec["path"][];
  sources?: WriterSource[];
};

export type BlueprintSection = {
  id: string;
  /** Stored key when the section has moved page, so its saved text follows it. */
  key?: string;
  title: string;
  source: SectionSource;
  /** Behind the info icon, in plain words: what this is for. */
  about?: string;
  /** BCA's recommended default, shown above the boxes. */
  tip?: string;
  /** What the section is built from. Shown on the admin map and behind the info icon. */
  from?: string[];
  /** Where the section is used once it is ready. Shown on the admin map and behind the info icon. */
  feeds?: string;
  /** Imported and From you sections: the facts they hold. */
  fields?: FieldSpec[];
  /** Written sections: other sections ("page:id") that should exist first. */
  needs?: string[];
  /** Written sections: the answers and material the writer reads. With `needs`, its contract. */
  uses?: SectionUses;
  /** Where this runs once it is live, so it is never copied in two places. */
  link?: { href: string; label: string };
  /** inline: each answer on one line, label on the left. For short contact details. */
  layout?: "inline";
  /** A section with its own editor instead of boxes. linkedin: the profile lookalike. */
  custom?: "linkedin";
  /** Extra controls that are not a single stored answer, such as social profiles or the business name on the profile. */
  extras?: ("socials" | "business")[];
  /**
   * page: the working section, open.
   * closed: kept on the page, shut until someone opens it.
   * stored: written for the tools, not shown on the page.
   */
  face?: "page" | "closed" | "stored";
  /**
   * Boxes we no longer ask (4 Nov). Stored with the section hidden, so nobody
   * is asked for them, but earlier answers still reach every writer that reads
   * them. Not shown on the page (5 Nov: the "boxes we no longer ask" toggle went).
   */
  retired?: boolean;
  /** Starts a part of a page, under this heading (About You: Story & Proof, Your Voice, Practice Setup). */
  part?: string;
};

/** Chip options where the label is the stored answer. */
function chips(labels: string[]): { value: string; label: string }[] {
  return labels.map((label) => ({ value: label, label }));
}

/** How they want to be known and the kind of coach they are. Word choice in every message. */
export const VOICE_STYLE_PATHS: FieldSpec["path"][] = [
  "practice.voice_known_for",
  "practice.voice_coaching_style",
];

/** Book, film, hobbies and stories. Analogies where there is room: newsletters, posts, nurture. */
export const VOICE_COLOUR_PATHS: FieldSpec["path"][] = [
  "practice.voice_favourite_book",
  "practice.voice_favourite_film",
  "practice.voice_hobbies",
  "practice.voice_stories",
];

export type BlueprintGroup = {
  label: string;
  /** Kept for later, not shown or written yet. */
  hidden?: boolean;
  /** The coach's own pages: on the overview, BCA never has a to do here. */
  yours?: boolean;
  /** Short line under the chapter title in the document. */
  intro: string;
  pages: BlueprintLink[];
};

export type ClassroomLink = { label: string; href: string };

export type BlueprintLink = {
  slug: string;
  title: string;
  href: string;
  heading: string;
  summary: string;
  /** One line for the Overview list and Board. The full summary sits at the top of the page. */
  short?: string;
  sections: BlueprintSection[];
  /** The how-to for this page, in the Classroom. Linked, not copied. */
  learn?: ClassroomLink[];
  /**
   * Not a page in the Blueprint (Zander, 7 Dec): coaches and BCA use the real one, at `href`.
   * Kept in the data for what Ava writes, its status and its old chat.
   */
  inApp?: true;
  /** Nobody is asked to write or check it: off the boards and out of what's waiting. Saved text is kept. */
  parked?: true;
};

const CLASSROOM = "/coach/academy/classroom";

/** Pages that became part of another (4 Nov), so old links still land. */
export const MOVED_PAGES: Record<string, string> = { story: "about", voice: "about", setup: "about" };

/** Pages with their own view instead of sections. */
export const SPECIAL_PAGES = ["command", "decisions", "blueprint"] as const;

const GROUPS: BlueprintGroup[] = [
  {
    // 4 Nov: About You is one page, so it sits here under the Overview instead of in a group of its own.
    label: "Start Here",
    yours: true,
    intro: "Where you are, and the one page you fill in: who you are, what you have done, and how you sound.",
    pages: [
      {
        slug: "command",
        title: "Overview",
        href: "/coach/blueprint",
        heading: "Your next best action",
        summary: "Where you are, what BCA is building, and the one thing that needs you.",
        sections: [],
      },
      {
        // 4 Nov: Story & Proof, Your Voice and Practice Setup became one page, so the
        // coach has one thing to fill in. Each section keeps its old stored key, so
        // answers, sign-offs and comments follow it.
        slug: "about",
        title: "About You",
        href: "/coach/blueprint/about",
        heading: "The one page you fill in",
        summary: "Your best results, how you sound, and how owners reach you. BCA writes everything else from it.",
        short: "Your results, how you sound, and how owners reach you.",
        sections: [
          {
            id: "experience",
            key: "story:experience",
            part: "Story & Proof",
            title: "Your career",
            source: "imported",
            about: "The roles on your LinkedIn, and any business of your own. Untick anything you do not want us to use. Open a role to say what you did there.",
            from: ["LinkedIn: roles, companies, industries and dates"],
            feeds: "Your market options, bio and LinkedIn rewrite",
            fields: [
              { path: "market.career", label: "Your career", kind: "career", help: "The roles you tick tell us which owners will trust you, and which industries to look in." },
              // Filled from the ticked roles, for the writers and pages that read them.
              { path: "market.roles_held", label: "Roles", kind: "list", required: true, hidden: true },
              { path: "market.industries_worked", label: "Industries and companies", kind: "list", required: true, hidden: true },
            ],
          },
          {
            id: "results",
            key: "story:results",
            title: "Commercial achievements",
            source: "from_you",
            about: "Your strongest results with numbers. The single most useful thing you can give us: every message we write leads with one.",
            from: ["Conversation: results from your career and for clients, with the number before, the number after, and how long it took"],
            feeds: "LinkedIn rewrite, campaign messaging, call script, your website",
            fields: [
              { path: "proof.career_results", label: "Results", kind: "results", required: true, example: "Cut debtor days from 74 to 31 in 9 months as Finance Director at Harlow & Pike", help: "From your career, your own business, or for a client. The number before, the number after, and how long it took. \"Grew profit a lot\" does not work. \"Grew profit from £150k to £900k in 3 years\" does. Client results beat career results.", ask: "What is the best result you have got for a business? Was it in a job, in your own business, or for a client? Tell me the number before, the number after, and how long it took. For example, profit went from £150k to £900k in 3 years." },
            ],
          },
          {
            id: "superpowers",
            key: "story:superpowers",
            title: "What owners come to you for",
            source: "from_you",
            about: "What people come to you for. It shapes your offer and how we describe you.",
            from: ["Conversation: superpowers"],
            feeds: "Your offer, LinkedIn rewrite",
            fields: [
              { path: "proof.superpowers", label: "What owners come to you for", kind: "longtext", required: true, example: "Finding the cash a business already has but cannot see. I have sat in the owner's chair, so I coach from the P&L, not a workbook.", help: "The thing people ask you for that others cannot do as well. Your career is already above, so no need to repeat it.", ask: "What do people come to you for that others cannot do as well?" },
            ],
          },
          {
            // 5 Nov: back as its own box (it had joined What owners come to you for on 4 Nov).
            id: "different",
            key: "story:different",
            title: "What makes you different",
            source: "from_you",
            about: "Why an owner would pick you over another adviser. It shapes how we describe you.",
            from: ["Conversation: what makes you different"],
            feeds: "Your offer, LinkedIn rewrite, campaign messaging",
            fields: [
              { path: "proof.uniqueness", label: "What makes you different", kind: "longtext", example: "I ran a £20m contractor myself, so I have sat where they sit. Most advisers have only read about it.", help: "Why an owner would pick you over another adviser.", ask: "Why would an owner pick you over another adviser? What makes you different?" },
            ],
          },
          {
            id: "problems",
            key: "story:problems",
            title: "Problems repeatedly solved",
            source: "from_you",
            about: "The problems owners and colleagues keep bringing you. These become the pain points in your messages.",
            from: ["Conversation: problems people ask you to solve"],
            feeds: "Pain points, campaign messaging, the 90-day brochure",
            fields: [
              { path: "proof.problems_asked", label: "Problems", kind: "list", lines: true, required: true, example: "We are busy but cash is always tight\nI cannot step away without things slipping", help: "In the owner's words if you can.", ask: "What problems do owners and colleagues keep asking you to help with?" },
            ],
          },
          {
            id: "credibility",
            // Moved from Who You Help; the stored key keeps its answers, sign-off and comments.
            key: "market:credibility",
            title: "Where you have credibility",
            source: "from_you",
            about: "Industries where owners would be impressed by your results, where you know the language, or where you already have contacts. We use this to recommend your market and build your prospect list.",
            from: ["LinkedIn: industries worked", "Conversation: industries you understand and can reach"],
            feeds: "Market options, prospect list",
            fields: [
              { path: "market.industries_credibility", label: "Where you have credibility", kind: "list", lines: true, required: true, example: "Building services\nM&E contractors\nYorkshire contractors through the local CIOB branch", help: "Industries where owners would be impressed by your results, where you know the language, or where you already have contacts.", ask: "Which industries would be most impressed by your results, and where do you already know people?" },
            ],
          },
          {
            // 4 Nov: its own box, so every question on About You has a full-size title.
            id: "avoid",
            key: "story:avoid",
            title: "Who you will not take",
            source: "from_you",
            about: "Owners you will not work with, whatever they pay. We leave them off your prospect lists.",
            from: ["Conversation: clients to avoid"],
            feeds: "Prospect list",
            fields: [
              { path: "market.avoid", label: "Who you will not take", kind: "list", lines: true, required: true, example: "Start-ups with no revenue\nAnyone looking for a quick fix", help: "Left off your prospect lists.", ask: "Who will you not work with, whatever they pay?" },
            ],
          },
          {
            // 4 Nov: these repeated other boxes. Proudest moments are results or stories, and
            // nearly every coach is hired by the owner or MD. Earlier answers still reach the writers.
            id: "story-earlier",
            key: "story:earlier",
            title: "Earlier answers",
            source: "from_you",
            face: "stored",
            retired: true,
            fields: [
              { path: "proof.proudest", label: "Proudest moments", kind: "list", lines: true, help: "These often become your best stories." },
              { path: "market.buyer_roles", label: "Who signs off", kind: "list", lines: true, help: "The person who says yes to hiring you. Blank means the owner or MD." },
            ],
          },
          {
            id: "known",
            key: "voice:known",
            part: "Your Voice",
            title: "How you want to be known",
            source: "from_you",
            about: "How you want owners to see you. Prospects need to recognise you, so you attract people you will work with for a long time.",
            feeds: "LinkedIn rewrite, campaign messaging, newsletters",
            fields: [
              { path: "practice.voice_known_for", label: "How you want to be known", kind: "chips", joined: true, max: 3, required: true, options: chips(["Straight talking", "Practical", "Been in your shoes", "Good with numbers", "Calm under pressure", "Gets things done", "Honest, even when it stings", "On the owner's side", "Big-picture thinker", "Eye for detail", "Warm and easy to talk to", "Challenges you"]), help: "Pick up to three, or add your own. This is how we set you apart.", ask: "How do you want to be perceived, and what do you want to be known for?" },
            ],
          },
          {
            // 4 Nov: its own box, so every question on About You has a full-size title.
            id: "style",
            key: "voice:style",
            title: "The kind of coach you are",
            source: "from_you",
            about: "Where you sit on three scales: mentor or coach, growth or lifestyle, tough love or nurturing. None is better than another.",
            feeds: "LinkedIn rewrite, campaign messaging, newsletters",
            fields: [
              { path: "practice.voice_coaching_style", label: "The kind of coach you are", kind: "text", widget: "style", required: true, help: "The three scales from the Classroom lesson on your coaching style. None is better than another. Pick where you really sit, not where you think you should.", ask: "These might seem a bit odd, but they help us write things that sound like you. Do you lean more mentor, telling owners what worked for you, or more coach, asking questions? More about growth, or about the owner's life? More tough love, or more nurturing?" },
            ],
          },
          {
            id: "notes",
            key: "voice:notes",
            title: "Phrases you use, and anything else",
            source: "from_you",
            about: "The sayings you use, where you are from, and anything we should know about how you come across. The writers get more of your voice from this than from any picker.",
            feeds: "Every message BCA writes for you",
            fields: [
              { path: "practice.voice_notes", label: "Phrases you use, and anything else", kind: "longtext", example: "Yorkshire, so plain and direct. I say \"right then\" a lot. Football analogies are fine, but don't overdo them.", help: "Optional, and the best place for your own words: sayings, where you are from, what to go easy on.", ask: "Are there sayings you use a lot, or anything about where you are from or how you talk that we should know?" },
            ],
          },
          {
            id: "sounds",
            key: "voice:sounds",
            title: "Sounds like you",
            source: "from_you",
            // 16 Nov: confusing, and the writers get the coach's voice from LinkedIn posts and the other answers. Earlier answers still reach them.
            face: "stored",
            retired: true,
            about: "A short message you would actually send. The writers copy its rhythm and words.",
            feeds: "Every message BCA writes for you",
            fields: [
              { path: "practice.voice_sounds_like", label: "Sounds like you", kind: "longtext", required: true, example: "Hi Dave, saw the new depot opening, congrats. Quick one: are you finding the extra site is eating the margin, or is it holding up?", help: "A message, a post, or a few lines you would write to an owner. Paste one you have sent if you like.", ask: "Could you write, or paste, a short message you would send to an owner, in your own words?" },
            ],
          },
          {
            id: "colour",
            key: "voice:colour",
            title: "Hobbies and sports",
            source: "from_you",
            about: "What you do outside work. We use it for comparisons in newsletters and lessons, so the writing has your colour, not ours.",
            feeds: "Newsletters, posts, lessons",
            fields: [
              { path: "practice.voice_hobbies", label: "Hobbies and sports", kind: "chips", options: chips(["Golf", "Football", "Rugby", "Cricket", "Running", "Cycling", "Walking", "The gym", "Swimming", "Sailing", "Fishing", "Cooking", "Travel", "Music", "Reading", "Gardening", "Motorsport", "Family time"]), help: "Newsletter comparisons come from these.", ask: "What hobbies and sports are you interested in?" },
            ],
          },
          {
            // 4 Nov: its own box, so every question on About You has a full-size title.
            id: "stories",
            key: "voice:stories",
            title: "A story you would share",
            source: "from_you",
            about: "Anything interesting that has happened to you, that we can put in a newsletter or a lesson.",
            feeds: "Newsletters, posts, lessons",
            fields: [
              { path: "practice.voice_stories", label: "A story you would share", kind: "longtext", example: "The Friday I found we had two weeks of cash left. I still use that when an owner says they are a bit tight.", help: "Optional. Anything interesting that has happened, that we can put in a newsletter or a lesson.", ask: "Is there a story you would like us to use in a newsletter or a lesson?" },
            ],
          },
          // 4 Nov: BCA sets the sliders from the call, so the coach is not asked. Writers still read them.
          {
            id: "tone",
            key: "voice:tone",
            title: "Your tone",
            source: "from_you",
            face: "stored",
            retired: true,
            about: "Five sliders for how you come across. BCA sets them from how you talk on your call. Move any that feel off.",
            from: ["Conversation transcript"],
            feeds: "Every message BCA writes for you",
            fields: [
              { path: "practice.tone", label: "Tone", kind: "text", widget: "tone", required: true, help: "Each slider becomes a plain instruction for the writers, so small moves matter." },
            ],
          },
          // 4 Nov: most coaches ticked the same few, and BCA's writing rules already ban them. Earlier answers still reach the writers.
          {
            id: "never",
            key: "voice:never",
            title: "Never sounds like you",
            source: "from_you",
            face: "stored",
            retired: true,
            about: "Phrases, styles or habits you never want in your name.",
            feeds: "Every message BCA writes for you",
            fields: [
              { path: "practice.voice_never", label: "Never sounds like you", kind: "chips", joined: true, options: chips(["Hype and big promises", "Jargon", "Pushy selling", "Exclamation marks", "Emojis", "\"I hope this finds you well\"", "Guru talk", "Too formal", "Too chatty", "Long messages"]), help: "Tap anything that would make you wince if it went out with your name on it, or add your own.", ask: "Is there anything you never want to sound like?" },
            ],
          },
          // 4 Nov: most coaches picked the same values, and they repeated How you want to be known. Earlier answers still reach the writers.
          {
            id: "stand",
            key: "voice:stand",
            title: "What you stand for",
            source: "from_you",
            face: "stored",
            retired: true,
            about: "Your values, and the people you click with. We use this so copy takes your side, not a generic coach's.",
            feeds: "Every message BCA writes for you",
            fields: [
              { path: "practice.voice_values", label: "What you stand for", kind: "chips", max: 5, options: chips(["Honesty", "Hard work", "Say it straight", "Look after your people", "Keep your word", "Family first", "Fairness", "Always learning", "Own your mistakes", "Do it properly", "Have fun", "Give back"]), help: "The values that matter to you, in yourself and in the people you work with. Pick up to five.", ask: "What do you stand for? The values and qualities that matter most to you." },
              { path: "practice.voice_like_in_people", label: "What you like in people", kind: "chips", max: 5, options: chips(["Gets stuck in", "Owns a mistake", "Can take a joke", "Keeps their word", "Curious", "Open to advice", "Ambitious", "Kind", "Straight with you", "On time"]), help: "Pick up to five.", ask: "What do you like in a person?" },
              // No longer asked on the page. Earlier answers still reach the voice writer.
              { path: "practice.voice_pet_peeves", label: "What annoys you", kind: "list", hidden: true },
            ],
          },
          {
            // 5 Nov: asked again (retired on 4 Nov). The stored key keeps earlier answers and sign-off.
            id: "voice-earlier",
            key: "voice:earlier",
            title: "Favourite book and film",
            source: "from_you",
            about: "We use these for comparisons in newsletters and posts, so the writing has your colour.",
            feeds: "Newsletters, posts, lessons",
            fields: [
              { path: "practice.voice_favourite_book", label: "Favourite book", kind: "text", example: "The Very Hungry Caterpillar", help: "Any book. Childhood, recent, does not matter. We use it for comparisons, not as a reading list.", ask: "What is your favourite book? Any book, from any time." },
              { path: "practice.voice_favourite_film", label: "Favourite film", kind: "text", example: "The Shawshank Redemption", help: "Used for comparisons in newsletters.", ask: "And your favourite film?" },
            ],
          },
          {
            id: "sound",
            key: "voice:sound",
            title: "How you sound",
            source: "we_build",
            // About You holds only the coach's answers. The guide is written for the tools.
            face: "stored",
            about: "Your voice guide, written from your answers under Your Voice. Every message we write follows it.",
            from: ["Your tone", "Sounds like you", "How you want to be known", "What you stand for", "What you love", "Conversation transcript", "LinkedIn About and posts"],
            feeds: "LinkedIn rewrite, campaign messaging, newsletters",
            needs: [],
            uses: {
              fields: [
                "practice.tone",
                "practice.voice_sounds_like",
                "practice.voice_never",
                "practice.voice_notes",
                "practice.voice_known_for",
                "practice.voice_coaching_style",
                "practice.voice_values",
                "practice.voice_like_in_people",
                "practice.voice_pet_peeves",
                "practice.voice_favourite_book",
                "practice.voice_favourite_film",
                "practice.voice_hobbies",
                "practice.voice_stories",
              ],
              sources: ["linkedin", "transcript"],
            },
          },
          {
            // 4 Nov: what they want from the practice, so campaigns and targets fit it.
            id: "goal",
            key: "setup:goal",
            part: "Practice Setup",
            // 16 Nov: one number instead of a free-text goal, so it is clear and the targets can use it.
            title: "Your monthly income goal",
            source: "from_you",
            about: "What you want to earn each month from coaching, 12 months from now. We plan your campaigns and targets around it.",
            feeds: "Your targets, how hard we run your campaigns",
            fields: [
              { path: "practice.goal_12_months", label: "Your monthly income goal", kind: "text", money: true, example: "12,000", help: "Pounds a month, 12 months from now. A rough number is fine.", ask: "In 12 months, how much do you want to earn a month from coaching?" },
            ],
          },
          {
            // 4 Nov: asked again. Every writer reads it (ALWAYS_READS).
            id: "visibility",
            key: "setup:visibility",
            title: "Can you market yourself openly?",
            source: "from_you",
            about: "Some coaches still have a job or a non-compete. If you need to keep it quiet, we present you as an expert adviser: we never say \"coach\" and never add a \"book a call\" link.",
            feeds: "Every message BCA writes for you, LinkedIn profile",
            fields: [
              {
                path: "identity.linkedin_visibility",
                label: "Can you market yourself openly?",
                kind: "enum",
                assume: "public",
                options: [
                  { value: "public", label: "Yes, I can say I'm a coach" },
                  { value: "discreet", label: "Not yet, keep it quiet" },
                ],
                help: "Choose Not yet if you still have a job or a non-compete.",
                ask: "Can you market yourself openly as a coach, or do you need to keep it quiet for now, say because of a job or a non-compete?",
              },
            ],
          },
          {
            id: "contact",
            key: "setup:contact",
            title: "Business and contact",
            source: "imported",
            layout: "inline",
            extras: ["business"],
            about: "Your business name, and how BCA and your clients reach you. Your phone is pulled from sign-up. WhatsApp uses that same number, and the time zone comes from your account.",
            from: ["Sign-up form: phone", "Your account time zone", "LinkedIn: location"],
            feeds: "Booking page, reminders, BCA team",
            fields: [
              { path: "identity.phone", label: "Phone", kind: "text", widget: "phone", required: true, example: "7700 900123", help: "For booking reminders and for the BCA team. Never shown on your public pages.", ask: "What is the best mobile number for us and for booking reminders?" },
              { path: "identity.practice_email", label: "Email", kind: "text", widget: "email", help: "Connect Gmail or Outlook. Practice emails go out from it, and the address appears here once it is connected." },
              { path: "identity.timezone", label: "Time zone", kind: "text", widget: "timezone", help: "Taken from your account, or from this browser if your account does not have one yet. Booked calls use it." },
              { path: "identity.address", label: "Address", kind: "text", example: "Unit 4, Wellington Court", help: "Where BCA can send things, and for your website or booking page if you want it shown." },
              { path: "identity.address_line2", label: "Address line 2", kind: "text", placeholder: "Optional" },
              { path: "identity.location", label: "Town or city", kind: "text", example: "Leeds", help: "Also used to target owners near you if you want local clients." },
              { path: "identity.postcode", label: "Postcode", kind: "text", example: "LS1 4AP" },
              { path: "identity.country", label: "Country", kind: "text", example: "United Kingdom" },
              { path: "identity.birthday", label: "Birthday", kind: "text", widget: "birthday", example: "14 March 1975", help: "So we can send you a card. The year is optional. Never used in your marketing." },
            ],
          },
          {
            id: "online",
            key: "setup:online",
            title: "Website and socials",
            source: "from_you",
            layout: "inline",
            about: "Your website if you have one, and the social profiles owners can find you on.",
            from: ["Your website", "Social profiles"],
            feeds: "Campaign links, your public page",
            extras: ["socials"],
            fields: [
              { path: "identity.website", label: "Website", kind: "text", placeholder: "yoursite.com, or leave blank and we use your Profit Coach page", help: "Your site, if you have one. Leave this blank and campaigns link to your Profit Coach page." },
            ],
          },
          {
            // 7 Dec: no longer asked. Coaches set their hours in Calls → Calendar settings.
            id: "calls",
            key: "setup:calls",
            title: "When you take calls",
            source: "from_you",
            face: "stored",
            fields: [
              { path: "working_times.prospect_call_hours", label: "Hours", kind: "text" },
            ],
          },
          {
            // 4 Nov: one place for whatever the other boxes miss. BCA and Ava read it, not the writers.
            id: "else",
            key: "setup:else",
            title: "Anything else we should know",
            source: "from_you",
            about: "Anything the other boxes missed: time away, a market you have your heart set on, a client you are already talking to. BCA and Ava read it. The writers don't, so none of it goes into your marketing.",
            feeds: "BCA and Ava",
            fields: [
              { path: "practice.anything_else", label: "Anything else we should know", kind: "longtext", rows: 7, example: "Away 10 to 24 December. I'd love to work with care homes if there's a market.", help: "Optional." },
            ],
          },
        ],
      },
    ],
  },
  {
    label: "Get Calls",
    intro: "Who you help, what hurts, and how we start the conversation.",
    pages: [
      {
        slug: "market",
        title: "Your Ideal Client",
        href: "/coach/blueprint/market",
        heading: "Know exactly who you are built to help",
        summary: "The one person every message is written to: who they are, what they are going through, and how they talk. We fill it in from your Blueprint Call. It's what we recommend, so tell us if anything looks wrong.",
        short: "The one owner every message is written to.",
        sections: [
          {
            id: "options",
            title: "Market options",
            source: "we_build",
            face: "closed",
            about: "Two or three markets, scored, with BCA's recommendation. You choose one on the Decision Call. Open this when you want the scores.",
            from: ["Story and proof", "Your market"],
            feeds: "Decision Call, your avatar",
            needs: [],
            uses: { fields: ["market.industries_credibility", "market.career", "market.industries_worked", "market.roles_held", "market.buyer_roles", "market.avoid", "proof.career_results", "proof.problems_asked", "proof.superpowers"], sources: ["linkedin", "transcript", "preread"] },
          },
          {
            id: "persona",
            title: "Who they are",
            source: "from_you",
            about: "The person every message is written to: who they are, where they spend their time, and how they think.",
            feeds: "Campaign messaging, LinkedIn, newsletters, call script",
            fields: [
              { path: "client.characteristics", label: "Who they are", kind: "list", required: true, example: "Early 50s, founder and MD of a 30-person engineering firm\nOn LinkedIn most days, plays golf at the weekend\nProud of what they have built, and wants it to run without them", help: "Age, role, family and money, where they spend their time, and what they value. Strongest first.", ask: "Describe the person you most want to help. Age, role, family, what they earn, and how they spend their time, in a few short lines." },
            ],
          },
          {
            id: "grid",
            title: "What they are going through",
            source: "from_you",
            about: "What they want less of, and what they want more of. Today and later both go in the same box.",
            feeds: "Pain points, campaign messaging, call script",
            fields: [
              { path: "client.pains_now", label: "Less of", kind: "list", required: true, example: "Every decision still comes back to him\nSales go up but the bank balance does not\nAnother five years of the same if nothing changes", help: "What they want less of: what hurts today, the daily frustrations, and what happens if they leave it. In their words, strongest first.", ask: "What does this person want less of right now, and what happens if they leave it? A few lines, strongest first." },
              { path: "client.desires_now", label: "More of", kind: "list", example: "A week he can plan himself\nTo be home for dinner\nA team that runs the day without him", help: "What they want more of: what they want soon, and the life they picture once this is solved.", ask: "What does this person want more of instead, soon and in the life they picture?" },
            ],
          },
          {
            id: "world",
            title: "In their words",
            source: "from_you",
            about: "How this person talks: what they say and think, and the words that would put them off.",
            feeds: "Campaign messaging, LinkedIn, newsletters, call script",
            fields: [
              { path: "client.says", label: "What they say and think", kind: "list", required: true, example: "I just need to get through this quarter\nEverything still comes back to me\nWhere is the money actually going?", help: "What they say out loud, what they think in private, and what they keep hearing from others. Their words, not marketing language.", ask: "What does this person say about their business when they are fed up? Use their actual words." },
              { path: "client.words_avoid", label: "Words to avoid", kind: "list", example: "Guru\nHustle\nPassive income", help: "Words that sound like everyone else, or that this person would not trust." },
            ],
          },
          {
            id: "triggers",
            title: "What makes them act",
            source: "from_you",
            about: "The moment they decide to get help, and what they say when they are interested and still hesitate.",
            feeds: "Campaign messaging, call script",
            fields: [
              { path: "client.buying_triggers", label: "The moment they act", kind: "list", required: true, example: "Misses something important at home\nLoses a big customer or a key person\nA year of growth with no more profit to show for it", help: "The event that finally makes them say enough.", ask: "What event finally makes this person decide to get help?" },
              { path: "client.objections", label: "Objections", kind: "list", example: "We cannot afford it right now\nWe have tried consultants before\nI have not got the time", help: "What they say when they are interested and still hesitate." },
            ],
          },
          {
            id: "why",
            title: "Why you",
            source: "from_you",
            about: "Why they would pick you rather than do it alone or hire someone else, and what earns their trust.",
            feeds: "The offer, campaign messaging",
            fields: [
              { path: "client.why_you", label: "Why you", kind: "longtext", required: true, example: "You have run a business like theirs, so you know where the time and the money really go, and you help them fix it without months spent on the basics.", help: "The difference they would care about: your authority, proof from owners like them, and any real limit on how many clients you take. Never invent a limit.", ask: "Why would they pick you, rather than do it alone or hire someone else? What proof would they trust?" },
            ],
          },
          {
            // 16 Nov: the prospect list is built from this. Pam's call notes fill it; "Who signs off" answers carry over as job titles.
            id: "list",
            title: "Who goes on your list",
            source: "from_you",
            about: "The owners we search for on LinkedIn: what their business does, how big it is, where it is, and their job titles. We build your prospect list from it.",
            feeds: "Your prospect list",
            fields: [
              { path: "market.list_sectors", label: "What their business does", kind: "list", required: true, example: "Independent gyms\nPadel, tennis and squash clubs\nClimbing centres", help: "The kinds of business to search for, one per line, in the words owners use about themselves. Each line can become its own list." },
              { path: "market.list_size", label: "How big", kind: "text", required: true, example: "Best: 11 to 50 staff, £2m to £20m turnover. Good: 51 to 200 staff. OK: 1 to 10 staff, or £1m to £2m", help: "Turnover and staff. Many owners never link their staff to the company page, so we also search the size band below." },
              { path: "market.list_where", label: "Where", kind: "text", example: "United Kingdom", help: "We search the whole UK. Name somewhere smaller only for a market that is in one place." },
              { path: "market.buyer_roles", label: "Job titles", kind: "list", example: "Owner\nFounder\nManaging Director\nCommercial Director", help: "Who says yes to hiring you. Owner, founder, CEO and MD are always searched; add any others." },
              { path: "market.list_leave_out", label: "Leave out", kind: "list", example: "Franchises and big chains\nCouncil-run leisure centres\nAnyone you already compete with", help: "Kinds of business to leave off the list." },
            ],
          },
          {
            id: "avatar",
            title: "The walkthrough",
            source: "we_build",
            face: "stored",
            about: "A written picture pulled from the boxes on this page. Nothing reads it now (9 Dec, job 360): every writer reads the boxes.",
            from: ["Who they are", "What they are going through", "In their words", "Market options"],
            needs: ["market:options"],
            uses: { fields: ["client.characteristics", "client.pains_now", "client.desires_now", "client.says", "client.words_avoid", "client.buying_triggers", "client.objections", "client.why_you", "market.buyer_roles", "market.industries_credibility", "proof.career_results"], sources: ["library", "transcript", "preread"] },
          },
          {
            id: "pains",
            title: "Pain points",
            source: "we_build",
            about: "A summary of what they are going through and what makes them act, to read through. Everything we write for you comes from the boxes above, so change a box, not this.",
            from: ["What they are going through", "What makes them act"],
            needs: [],
            uses: { fields: ["client.pains_now", "client.desires_now", "client.says", "client.buying_triggers", "client.objections"], sources: ["library", "transcript"] },
          },
        ],
      },
      {
        slug: "linkedin",
        title: "LinkedIn Profile",
        href: "/coach/blueprint/linkedin",
        heading: "Look credible before someone replies",
        summary: "Your LinkedIn as owners see it today, and the new version written from your Blueprint, ready to copy across.",
        short: "Your profile today, and the new one to copy across.",
        sections: [
          {
            id: "profile",
            title: "Your profile today",
            source: "imported",
            face: "stored",
            about: "What owners see now. Imported from LinkedIn so the rewrite has a before.",
            from: ["LinkedIn import"],
            feeds: "Profile rewrite",
            fields: [
              { path: "identity.linkedin_url", label: "LinkedIn", kind: "text", required: true, example: "linkedin.com/in/pamwoodford" },
              { path: "identity.linkedin_headline", label: "Headline", kind: "text", placeholder: "Not imported yet. Click to paste your headline.", help: "The line under your name. Owners read it before anything else." },
              { path: "identity.linkedin_about", label: "About", kind: "longtext", placeholder: "Not imported yet. Click to paste your About section.", help: "Your About section as it reads today." },
            ],
          },
          {
            id: "rewrite",
            title: "Your profile",
            source: "from_you",
            custom: "linkedin",
            about: "Your LinkedIn as owners see it. Switch between today and the new version, click any part to rewrite it from your Blueprint, then copy it across to LinkedIn.",
            from: ["LinkedIn import", "Your voice", "Your ideal client", "Your offer", "Story and proof"],
            feeds: "The coach's LinkedIn profile",
          },
        ],
      },
      {
        // The lists, and how we found them, are in Contacts.
        slug: "lists",
        title: "Prospect lists",
        href: "/coach/contacts",
        inApp: true,
        heading: "Who we reach out to",
        summary: "The lists of owners your campaigns go to: who is on each one, how we found them on LinkedIn, and how many came in.",
        short: "Who your campaigns go to, and how we found them.",
        sections: [],
      },
      {
        slug: "campaigns",
        title: "Campaigns",
        href: "/coach/campaigns",
        inApp: true,
        heading: "Create a repeatable flow of conversations",
        // The sections below are for Ava's campaign writers. BCA checks the words on the coach's Launch tab.
        summary: "The four campaigns that start conversations with owners, whether each one is on, and what each needs from you. They run in Campaigns.",
        short: "The four campaigns, and what each needs from you.",
        sections: [
          {
            id: "connection",
            key: "campaigns:messaging",
            title: "Connection campaign",
            source: "we_build",
            about: "For new owners from your list, 2nd and 3rd degree. A connection request with a short note, then five follow-ups over two weeks. The main way coaches get calls.",
            from: ["Your ideal client", "Commercial achievements", "Your voice"],
            feeds: "Get Calls connection campaign",
            needs: ["voice:sound"],
            uses: { fields: ["proof.career_results", "market.industries_credibility", ...IDEAL_CLIENT_PATHS, ...VOICE_STYLE_PATHS], sources: ["linkedin", "library", "preread"] },
            link: { href: "/coach/campaigns", label: "Open your campaigns" },
          },
          {
            // Not one of the four campaigns (28 Nov), so nothing waits on it.
            id: "conversation",
            title: "Existing connections",
            source: "we_build",
            face: "stored",
            about: "For people you're already connected with on LinkedIn but have never spoken to. Four short messages that start a chat and offer the free BOSS Score.",
            from: ["Your ideal client", "Commercial achievements", "Your voice"],
            feeds: "Get Calls message campaign",
            needs: ["voice:sound"],
            uses: { fields: ["proof.career_results", "market.industries_credibility", ...IDEAL_CLIENT_PATHS, ...VOICE_STYLE_PATHS], sources: ["library", "preread"] },
            link: { href: "/coach/campaigns", label: "Open your campaigns" },
          },
          {
            id: "reactivation",
            title: "Reactivation campaign",
            source: "we_build",
            face: "stored",
            about: "For people you already know: past colleagues, old contacts, and anyone who connected or replied before and went quiet. Up to three short messages that restart the conversation.",
            from: ["Experience", "Commercial achievements", "Short bio", "Your voice"],
            feeds: "Get Calls reactivation campaign",
            needs: ["story:bio", "voice:sound"],
            uses: { fields: ["market.roles_held", "market.industries_worked", "proof.career_results", "proof.superpowers", ...VOICE_STYLE_PATHS, "practice.voice_stories", "practice.voice_hobbies"], sources: ["linkedin"] },
            link: { href: "/coach/campaigns", label: "Open your campaigns" },
          },
        ],
      },
      {
        // Posts and the newsletter are in Get Calls. The sections are kept for Ava's writers and what's already saved.
        slug: "content",
        title: "Content",
        href: "/coach/content",
        inApp: true,
        parked: true,
        heading: "Stay in front of your network between campaigns",
        summary: "What your newsletter is called, who it is for and where it sends people, then your post pillars. The issues themselves live in Get Calls, under Newsletter.",
        short: "Your newsletter, and what you post about.",
        sections: [
          {
            id: "info",
            title: "Newsletter",
            source: "from_you",
            face: "stored",
            layout: "inline",
            about: "The name, who it is for, what it promises, how often it goes out, and the call to action. Every issue uses these.",
            link: { href: "/coach/newsletters", label: "Open your newsletter" },
            fields: [
              {
                path: "practice.newsletter_cadence",
                label: "How often",
                kind: "enum",
                assume: "fortnightly",
                options: [
                  { value: "weekly", label: "Weekly" },
                  { value: "fortnightly", label: "Fortnightly" },
                  { value: "monthly", label: "Monthly" },
                ],
              },
              { path: "practice.newsletter_name", label: "Name", kind: "text", placeholder: "Scaffolding Profit Notes" },
              {
                path: "practice.newsletter_description",
                label: "Positioning",
                kind: "longtext",
                placeholder: "A note for owners who want cash in the business, not just turnover.",
                help: "One line on what readers get and why it is worth opening. It becomes the description on LinkedIn.",
              },
              { path: "practice.newsletter_audience", label: "Who it's for", kind: "text", placeholder: "Scaffolding company owners" },
              {
                path: "practice.newsletter_cta",
                label: "Call to action",
                kind: "text",
                placeholder: "If you want a hand with this, book a Discovery call.",
                help: "The wording that goes on the end of every issue.",
              },
            ],
          },
          // Moved from the old Content page; the stored key keeps its posts, sign-off and comments.
          {
            id: "kit",
            key: "content:posts",
            title: "Posts",
            source: "we_build",
            face: "stored",
            about: "Content pillars, twelve post ideas, and two posts ready to go.",
            from: ["Story and proof", "Your ideal client", "Your voice"],
            feeds: "LinkedIn posts",
            needs: ["voice:sound"],
            uses: {
              fields: [
                ...IDEAL_CLIENT_PATHS,
                "proof.career_results",
                "proof.superpowers",
                "practice.method_name",
                "practice.method_steps",
                "practice.method_story",
                "practice.voice_values",
                ...VOICE_STYLE_PATHS,
                ...VOICE_COLOUR_PATHS,
              ],
              sources: ["transcript"],
            },
          },
          // The issue and its pieces are still written here, and shown in the Newsletter tab (Get Clients, Content).
          {
            id: "newsletter",
            title: "Newsletter",
            source: "we_build",
            face: "stored",
            about: "One topic with a strong title and opening, one clear point, and one ask at the end.",
            from: ["Your ideal client", "Commercial achievements", "Your voice"],
            feeds: "LinkedIn newsletter",
            needs: ["voice:sound"],
            uses: {
              fields: [
                "proof.career_results",
                "identity.phone",
                "identity.website",
                ...IDEAL_CLIENT_PATHS,
                "market.industries_credibility",
                "practice.newsletter_cadence",
                "practice.newsletter_name",
                "practice.newsletter_description",
                "practice.newsletter_audience",
                "practice.newsletter_cta",
                "practice.method_name",
                "practice.method_steps",
                "practice.method_story",
                "practice.voice_values",
                ...VOICE_STYLE_PATHS,
                ...VOICE_COLOUR_PATHS,
              ],
            },
          },
          {
            id: "cover",
            title: "Cover",
            source: "we_build",
            face: "stored",
            about: "The banner for this issue: the headline, the line under it, and what the picture shows.",
            from: ["Newsletter"],
            feeds: "The newsletter header image",
            needs: ["content:newsletter"],
            uses: { fields: ["market.industries_credibility", ...VOICE_STYLE_PATHS] },
          },
          {
            id: "inbox",
            title: "Inbox",
            source: "we_build",
            face: "stored",
            about: "The note to your top 100. The first line is theirs to personalise from one of that person's posts.",
            from: ["Newsletter", "Your voice"],
            feeds: "LinkedIn inbox",
            needs: ["content:newsletter"],
            uses: { fields: ["identity.phone", "identity.website", "client.words_avoid", ...VOICE_STYLE_PATHS] },
          },
          {
            id: "post",
            title: "Post",
            source: "we_build",
            face: "stored",
            about: "A feed post on the strongest idea in the issue, pointing people at the newsletter.",
            from: ["Newsletter", "Your voice"],
            feeds: "LinkedIn feed",
            needs: ["content:newsletter"],
            uses: { fields: ["client.words_avoid", ...VOICE_STYLE_PATHS] },
          },
          {
            id: "inmail",
            title: "InMail",
            source: "we_build",
            face: "stored",
            about: "An InMail with the main point of the issue, a link to it, and the offer of a call.",
            from: ["Newsletter", "Your voice"],
            feeds: "LinkedIn InMail",
            needs: ["content:newsletter"],
            uses: { fields: ["identity.phone", "identity.website", "client.words_avoid", ...VOICE_STYLE_PATHS] },
          },
          {
            id: "article",
            title: "Article",
            source: "we_build",
            face: "stored",
            about: "A longer piece on the same topic. It points back to the newsletter and the Discovery call.",
            from: ["Newsletter", "Your ideal client", "Your voice"],
            feeds: "LinkedIn articles",
            needs: ["content:newsletter"],
            uses: {
              fields: ["identity.phone", "identity.website", "proof.career_results", "client.pains_now", ...VOICE_STYLE_PATHS, ...VOICE_COLOUR_PATHS],
            },
          },
          {
            id: "analogy",
            title: "Analogy",
            source: "we_build",
            face: "stored",
            about: "One clear point, taught through a sport, hobby, book or film they already named.",
            from: ["Your ideal client", "Your voice"],
            feeds: "A later LinkedIn newsletter",
            needs: ["voice:sound"],
            uses: {
              fields: [
                "market.industries_credibility",
                ...IDEAL_CLIENT_PATHS,
                "proof.career_results",
                "identity.phone",
                "identity.website",
                "practice.voice_favourite_book",
                "practice.voice_favourite_film",
                "practice.voice_hobbies",
                "practice.voice_stories",
              ],
              sources: ["transcript"],
            },
          },
          {
            id: "kpis",
            title: "KPIs",
            source: "we_build",
            face: "stored",
            about: "What a good week looks like in the hobby, set next to what a good week looks like in the business.",
            from: ["Your ideal client", "Your voice"],
            feeds: "A later LinkedIn newsletter",
            needs: ["voice:sound"],
            uses: {
              fields: [
                "market.industries_credibility",
                ...IDEAL_CLIENT_PATHS,
                "proof.career_results",
                "identity.phone",
                "identity.website",
                "practice.voice_favourite_book",
                "practice.voice_favourite_film",
                "practice.voice_hobbies",
              ],
            },
          },
        ],
      },
    ],
  },
  {
    label: "Win Clients",
    intro: "What you sell, how you describe it, how you price it, and what you say on the call.",
    pages: [
      {
        slug: "offer",
        title: "Your Offer",
        href: "/coach/blueprint/offer",
        heading: "Make the destination clear, then make it easy to buy",
        summary: "What you sell, who it is for and the price. We agree it with you on your Blueprint Call, write it up, and you check it here.",
        short: "What you sell, who it is for and the price.",
        learn: [
          { label: "Set up a new client", href: `${CLASSROOM}/coach-clients/coach-clients-client-onboarding-how-to-setup-a-new-client` },
          { label: "Session 1: Profit system and dashboard", href: `${CLASSROOM}/coach-clients/coach-clients-client-onboarding-session-1-profit-systems-dashboard` },
          { label: "Session 2: Leverage and the critical issue", href: `${CLASSROOM}/coach-clients/coach-clients-client-onboarding-session-2-leverage-critical-issues` },
          { label: "Session 3: The three-year plan", href: `${CLASSROOM}/coach-clients/coach-clients-client-onboarding-session-3-align-3-year-plan` },
          { label: "Session 4: The ninety-day plan", href: `${CLASSROOM}/coach-clients/coach-clients-client-onboarding-session-4-ninety-day-plan` },
          { label: "How to start a session", href: `${CLASSROOM}/coach-clients/coach-clients-coachiing-session-structure-how-to-start-a-coaching-session` },
          { label: "How to end a session", href: `${CLASSROOM}/coach-clients/coach-clients-coachiing-session-structure-how-eo-end-a-coaching-session` },
        ],
        sections: [
          {
            id: "lines",
            title: "Your offer in three lengths",
            source: "we_build",
            about: "How you describe what you do in a line, a sentence and a paragraph, each marked with where to use it.",
            from: ["The offer", "The destination", "Guarantee", "Your voice"],
            feeds: "LinkedIn headline and About, introductions, messages, the 90-day brochure, proposals",
            needs: ["offer:direction"],
            uses: { fields: ["practice.more_of", "practice.less_of", "practice.help_with", "practice.guarantee_terms", "proof.career_results"] },
          },
          {
            id: "direction",
            title: "The offer",
            source: "we_build",
            about: "The one-page offer: who you help, the promise, the strategy, the guarantee, and what working together is. Price stays in the section above.",
            tip: "Same skeleton as Imperium's finalised offer. The words should sound like James Baker, John McCarthy or Will Walsh, not like EasyGrow.",
            from: ["The destination", "What you help with", "Your ideal client", "Story and proof", "Guarantee"],
            feeds: "Decision Call, call script, LinkedIn rewrite, three lengths",
            // Not the bio: the offer reads the proof answers and the Ideal Client boxes directly.
            needs: [],
            uses: {
              fields: [
                "practice.more_of",
                "practice.less_of",
                "practice.help_with",
                "practice.offer_timeframe",
                "practice.method_name",
                "practice.method_steps",
                "practice.guarantee_terms",
                "practice.session_rhythm",
                "proof.superpowers",
                "proof.uniqueness",
                "proof.problems_asked",
                "proof.career_results",
                ...IDEAL_CLIENT_PATHS,
                "market.avoid",
              ],
              sources: ["preread"],
            },
          },
          {
            id: "fee",
            title: "Price and terms",
            source: "from_you",
            about: "What you charge and how clients pay. We draft it in BCA's standard wording from your Blueprint Call, and you change the numbers.",
            tip: "Taki puts payment after the promise and the guarantee. Most BCA coaches start at £1,450 a month and add £500 every two to four clients. Offer six months upfront as the alternative to monthly.",
            from: ["Blueprint Call: price and payment terms"],
            feeds: "Your offer, proposal and payment, 90-day plan",
            fields: [
              { path: "practice.min_fee", label: "Price and terms", kind: "longtext", required: true, example: "£1,500 a month with a six-month minimum, or six months upfront", help: "We draft this in BCA's standard wording. Change the numbers if they are not right. We never quote below it.", ask: "What do you want to charge a month, and how should clients pay?" },
            ],
          },
          {
            // 16 Dec (Zander): the page reads like Imperium's: the three lengths, the offer, the price, then what Ava builds them from.
            part: "What it's built from",
            id: "destination",
            title: "The destination",
            source: "from_you",
            about: "What owners get more of, and less of, when they work with you. In your words.",
            from: ["Conversation: what they get more of and less of"],
            feeds: "The written offer, three lengths, call script",
            fields: [
              { path: "practice.more_of", label: "They get more of", kind: "list", required: true, pair: true, cue: "more", example: "A weekly number the team actually hits\nA Friday they can leave on", help: "Short lines, in your words. Strongest first. Not a system name.", ask: "In your words, what do owners get more of when they work with you? A few short lines, strongest first." },
              { path: "practice.less_of", label: "They get less of", kind: "list", required: true, pair: true, cue: "less", example: "Chasing the team\nBeing the one who holds every job", help: "What goes away. Same idea as Jon Street: more of, less of.", ask: "And what do they get less of? A few short lines, strongest first." },
            ],
          },
          {
            id: "help",
            title: "What you help with",
            source: "from_you",
            about: "The specific work, in your language. Write it. Do not pick from a list of Profit System areas.",
            tip: "James: the weekly number, the 90-day plan, roles so the MD is not chasing. John: cash and margin first, then the team so the hours do not snap back. Will: get through the make-or-break stretch with a plan.",
            from: ["Conversation: what they actually help with, and how long until a first result"],
            feeds: "The written offer, call script",
            fields: [
              { path: "practice.help_with", label: "What you help with", kind: "list", required: true, example: "The weekly number the team actually reviews\nA 90-day plan that sticks\nRoles so the MD is not chasing everyone", help: "Three to six lines, their words. Things that are not on the Profit System list are fine.", ask: "What do you actually help owners with? A few short lines, in your own words." },
              { path: "practice.offer_timeframe", label: "First result they can point to", kind: "text", example: "A number they trust within 90 days", help: "How long until something has changed that they can point at. Leave blank if you would rather not name a clock.", ask: "How soon would a new client see their first win? It is fine to skip this one." },
            ],
          },
          {
            id: "guarantee",
            title: "Guarantee",
            source: "from_you",
            about: "Whether you take some of the risk of saying yes. You do not need one. If you have one, keep it simple.",
            tip: "Taki's diamond: the guarantee removes risk after the promise is clear. Never guarantee income or results you do not control. A short trial (\"try it for 60 days, stop if it is not right\") is the simplest kind.",
            from: ["Conversation: guarantee or not, and the terms"],
            feeds: "Your offer, call script, proposal",
            fields: [
              { path: "practice.guarantee_terms", label: "Guarantee", kind: "longtext", example: "Try it for 60 days. If it is not right for you, stop and pay nothing more.", help: "In your words. Leave it empty for no guarantee. We write the short versions from it.", ask: "Would you offer a guarantee, such as a trial period they can stop after, or would you rather not?" },
            ],
          },
          {
            // Retired 16 Dec (Zander): every coach uses the BCA format. Stored answers still reach the writers.
            id: "format",
            key: "deliver:format",
            title: "How you deliver",
            source: "from_you",
            face: "stored",
            retired: true,
            about: "How you run client work, in one line. Empty means the BCA format.",
            tip: "The BCA format: weekly sessions for the first four to six weeks for quick wins, then two 90-minute sessions a month. Stack clients on the same days.",
            from: ["Conversation: how you work with clients"],
            feeds: "Your offer, proposal, client onboarding",
            fields: [
              { path: "practice.session_rhythm", label: "How you deliver", kind: "longtext", example: "One-to-one coaching, weekly for the first six weeks, then two 90-minute sessions a month", help: "Leave it empty and we use the BCA format. Change it only if you work differently.", ask: "Do you want to work the BCA way, one-to-one and weekly at first, or differently?" },
            ],
          },
          {
            // Retired 16 Dec (Zander): every coach uses the Profit System, so it's never asked or drafted. Stored answers (Jack Gallon's) still reach the writers.
            id: "method",
            title: "Your method",
            source: "from_you",
            face: "stored",
            retired: true,
            about: "Your own way of doing the work, if you have one: a name, the steps in order, and where it came from. Your posts, newsletter, profile and campaigns lead with it. Leave it empty to use the Profit System.",
            tip: "Three to seven steps, each a word or two and a line on what it means. A first newsletter issue can cover them all, then one issue per step.",
            from: ["Conversation or a voice note: how you do the work, step by step"],
            feeds: "Posts, newsletter, LinkedIn Featured and Experience, campaigns, the written offer",
            fields: [
              { path: "practice.method_name", label: "Name", kind: "text", example: "The 6 Cs of a listing that lasts", help: "Short and plain. Leave it empty if you don't have one.", ask: "Do you have your own way of doing the work, with a name? It's fine if not." },
              { path: "practice.method_steps", label: "The steps, in order", kind: "list", example: "Channels: which kinds of shop first\nCustomers: which buyer first, and why\nCash: does the whole deal make money", help: "One line each: the step, then what it means.", ask: "What are the steps, in order? One line each." },
              { path: "practice.method_story", label: "Where it came from", kind: "longtext", example: "Tesco rang in 2020 and asked for three of our products for Christmas. We made no money from it, and it taught me to ask six questions before any listing.", help: "The story that shows why it matters. Real events only.", ask: "What happened that taught you this way of working?" },
            ],
          },
          {
            id: "bio",
            // Moved from Your Story and Proof (About You holds only the coach's answers), then off the LinkedIn page; the stored key keeps every bio.
            key: "story:bio",
            title: "Your bio",
            source: "we_build",
            // Still written for the coach site and campaigns; not shown here, as its facts are already in About You.
            face: "stored",
            about: "Written from your Story and Proof: a short bio, and the same bio for partners and events.",
            from: ["Story and proof"],
            feeds: "LinkedIn About, introductions, newsletter sign-off, the 90-day brochure in Toolkit",
            needs: [],
            uses: { fields: ["proof.career_results", "proof.superpowers", "proof.uniqueness", "proof.proudest", "proof.problems_asked", "market.career", "market.roles_held", "market.industries_worked", "market.industries_credibility", ...VOICE_STYLE_PATHS], sources: ["linkedin", "transcript"] },
          }
        ],
      },
      {
        // Off for now (Zander, 7 Dec). Saved pitches are kept: the sales call scripts read them.
        slug: "sales",
        title: "Personalised Pitch",
        href: "/coach/scripts",
        inApp: true,
        parked: true,
        heading: "Know exactly what to say when a prospect is interested",
        summary: "The Profit System pitch in your words: learn it once, then tailor it to each owner's number-one problem.",
        short: "Your pitch in your words, tailored to each owner.",
        learn: [
          { label: "What is a value session", href: `${CLASSROOM}/win-clients/win-clients-getting-paid-clients-using-value-sessions-what-is-a-value-session` },
          { label: "How to deliver a value session", href: `${CLASSROOM}/win-clients/win-clients-getting-paid-clients-using-value-sessions-how-to-deliver-a-value-session` },
          { label: "How to sell on a value session", href: `${CLASSROOM}/win-clients/win-clients-getting-paid-clients-using-value-sessions-how-to-sell-on-a-value-session` },
        ],
        sections: [
          {
            id: "script",
            title: "Your personalised pitch",
            source: "we_build",
            face: "stored",
            about: "What to say on the sales call, from the opening to the price and close, with your clients' objections answered. Ava can tailor it to each prospect before a call.",
            from: ["BCA sales conversation", "Your ideal client", "Your offer"],
            feeds: "Your sales calls",
            needs: ["offer:direction"],
            uses: { fields: ["proof.career_results", ...IDEAL_CLIENT_PATHS, "practice.min_fee"] },
            link: { href: "/coach/calls", label: "Open your call reviews" },
          },
        ],
      },
    ],
  },
  {
    label: "Later",
    hidden: true,
    intro: "Kept for later, not shown yet.",
    pages: [
      {
        slug: "ninety",
        title: "Your First 90 Days",
        href: "/coach/blueprint/ninety",
        heading: "Know exactly what happens next",
        summary: "The objective, the weekly numbers, and this week.",
        short: "Your goal, your weekly numbers and this week.",
        sections: [
          {
            id: "quarter",
            key: "ninety:quarter",
            title: "Your 90-day launch plan",
            source: "we_build",
            about: "Your plan for the first quarter: the goal, the weekly numbers that get you there, and what to do this week.",
            from: ["Your offer", "Price and terms", "When you take calls"],
            feeds: "Your weekly check-ins with BCA",
            needs: ["offer:direction"],
            uses: { fields: ["practice.min_fee", "working_times.prospect_call_hours"] },
          },
        ],
      },
    ],
  },
];

/**
 * A box we no longer ask never blocks anything (16 Nov): nobody can see it to
 * fill it in, so it is never required. Earlier answers still reach the writers.
 */
for (const group of GROUPS) {
  for (const page of group.pages) {
    for (const section of page.sections) {
      if (section.retired && section.fields) section.fields = section.fields.map(({ required: _required, ...field }) => field);
    }
  }
}

export const BLUEPRINT_GROUPS: BlueprintGroup[] = GROUPS.filter((group) => !group.hidden);

/** What people see as the Blueprint: the pages that are really in it. */
export const BLUEPRINT_MENU: BlueprintGroup[] = BLUEPRINT_GROUPS.map((group) => ({ ...group, pages: group.pages.filter((page) => !page.inApp) })).filter((group) => group.pages.length > 0);

export const BLUEPRINT_PAGES = BLUEPRINT_GROUPS.flatMap((group) => group.pages);

/** The stored key for a section: "page:id", or its own key if it moved page. */
export function sectionKey(page: Pick<BlueprintLink, "slug">, section: Pick<BlueprintSection, "id" | "key">): string {
  return section.key ?? `${page.slug}:${section.id}`;
}

export function blueprintPage(slug: string): BlueprintLink | null {
  return BLUEPRINT_PAGES.find((page) => page.slug === slug) ?? null;
}

/** Waiting work on a parked page ("page:content"): kept, but nobody is asked to check it. */
export function parkedJob(jobKey: string): boolean {
  return jobKey.startsWith("page:") && Boolean(blueprintPage(jobKey.slice(5))?.parked);
}

export type SectionRef = { group: BlueprintGroup; page: BlueprintLink; section: BlueprintSection; key: string };

/** Every section in document order, with its "page:id" key. */
export const BLUEPRINT_SECTIONS: SectionRef[] = BLUEPRINT_GROUPS.flatMap((group) =>
  group.pages.flatMap((page) =>
    page.sections.map((section) => ({ group, page, section, key: sectionKey(page, section) }))
  )
);

export function sectionByKey(key: string): SectionRef | null {
  return BLUEPRINT_SECTIONS.find((ref) => ref.key === key) ?? null;
}

/** We build sections in an order where every section comes after what it needs. */
export function buildOrder(): string[] {
  const keys = BLUEPRINT_SECTIONS.filter((r) => r.section.source === "we_build").map((r) => r.key);
  const done = new Set<string>();
  const out: string[] = [];
  const visit = (key: string, depth = 0) => {
    if (done.has(key) || depth > 20) return;
    for (const need of sectionByKey(key)?.section.needs ?? []) visit(need, depth + 1);
    done.add(key);
    out.push(key);
  };
  keys.forEach((k) => visit(k));
  return out;
}

export function fieldValue(
  payload: PracticeKnowledgePayload,
  path: FieldSpec["path"]
): Sourced<unknown> | null {
  const [group, key] = path.split(".") as [Group, string];
  const bucket = payload[group] as Record<string, Sourced<unknown> | null> | undefined;
  return bucket?.[key] ?? null;
}

export function fieldFilled(payload: PracticeKnowledgePayload, field: FieldSpec): boolean {
  const value = fieldValue(payload, field.path);
  if (field.kind === "rows") {
    const rows = value?.value;
    if (!Array.isArray(rows)) return false;
    const keys = (field.columns ?? []).map((column) => column.key);
    return rows.some((row) => {
      if (!row || typeof row !== "object") return false;
      const rec = row as Record<string, unknown>;
      return keys.some((key) => String(rec[key] ?? "").trim());
    });
  }
  return isFilledSourced(value);
}

export type SectionState = "ready" | "open" | "building";

/** Where a section stands for one coach. Drives the chips, the "still needed" list, and the admin map. */
export function sectionState(ref: SectionRef, row: PracticeKnowledgeRow): SectionState {
  const { section, key } = ref;
  if (section.source === "we_build") return row.built_sections[key] ? "ready" : "building";
  const required = (section.fields ?? []).filter((f) => f.required);
  // A section with nothing required is never blocking, so it counts as ready.
  return required.every((f) => fieldFilled(row.payload, f)) ? "ready" : "open";
}

/** Imported and From you sections that still need something from the coach. About You only: BCA fills in the boxes on every other page. */
export function stillNeeded(row: PracticeKnowledgeRow): SectionRef[] {
  return BLUEPRINT_SECTIONS.filter(
    (ref) =>
      ref.group.yours &&
      (ref.section.source === "from_you" || ref.section.source === "imported") &&
      sectionState(ref, row) === "open"
  );
}

/** Every answer a written section reads, its own and through the sections it needs. */
export function sectionReads(key: string, seen: Set<string> = new Set()): Set<string> {
  const out = new Set<string>();
  if (seen.has(key)) return out;
  seen.add(key);
  const section = sectionByKey(key)?.section;
  for (const path of section?.uses?.fields ?? []) out.add(path);
  for (const need of section?.needs ?? []) for (const path of sectionReads(need, seen)) out.add(path);
  return out;
}

/** Answers every writer is given, whatever its contract says. */
export const ALWAYS_READS: FieldSpec["path"][] = ["identity.linkedin_visibility", "identity.location"];

/** Every answer an output reads, through its contract and everything under it. */
export function outputReads(output: BlueprintOutput): Set<string> {
  const own = output.section ? sectionByKey(output.section)?.section : undefined;
  const out = new Set<string>([...ALWAYS_READS, ...((own?.uses ?? output.uses)?.fields ?? [])]);
  for (const need of own?.needs ?? output.needs ?? []) for (const path of sectionReads(need)) out.add(path);
  return out;
}

let reachCache: Map<string, number> | null = null;

/** How many of the outputs the coach gets read this answer. Higher means ask for it sooner. */
export function answerReach(path: string): number {
  if (!reachCache) {
    reachCache = new Map();
    for (const output of BLUEPRINT_OUTPUTS) {
      for (const read of outputReads(output)) reachCache.set(read, (reachCache.get(read) ?? 0) + 1);
    }
  }
  return reachCache.get(path) ?? 0;
}

/** Page order breaks ties: proof first, then the market, the offer, and the practical setup last. */
const ASK_ORDER = ["story", "market", "offer", "linkedin", "voice", "setup"];

/**
 * Open fields with the question to ask, for the AI conversation agenda. The
 * answers most outputs depend on come first, so a short conversation still
 * captures what matters.
 */
export function openQuestions(row: PracticeKnowledgeRow): { path: string; label: string; ask: string }[] {
  const out: { path: string; label: string; ask: string; reach: number }[] = [];
  const ordered = [...BLUEPRINT_SECTIONS].sort(
    (a, b) =>
      (ASK_ORDER.indexOf(a.page.slug) + 1 || 99) - (ASK_ORDER.indexOf(b.page.slug) + 1 || 99)
  );
  for (const ref of ordered) {
    // Ava asks only for the coach's own pages; BCA researches the rest or agrees it on the Blueprint Call.
    if (!ref.group.yours || ref.section.face === "stored") continue;
    for (const field of ref.section.fields ?? []) {
      if (!field.ask || fieldFilled(row.payload, field)) continue;
      out.push({ path: field.path, label: `${ref.section.title}: ${field.label}`, ask: field.ask, reach: answerReach(field.path) });
    }
  }
  return out.sort((a, b) => b.reach - a.reach).map(({ path, label, ask }) => ({ path, label, ask }));
}

export type CommandCenterModel = {
  lead: string;
  detail: string;
  completion: string;
  milestone: string;
  action: { label: string; href: string };
  building: string;
  call: string;
  recommendation: string;
  blocker: string;
  progress: string[];
};

export function commandCenter(row: PracticeKnowledgeRow): CommandCenterModel {
  const missing = row.missing_fields ?? [];
  const report = row.report_payload;
  const booked = row.payload.review.decision_call_booked_at?.value;
  const proofOpen = missing.includes("proof.career_results");
  const askedOpen =
    missing.includes("proof.problems_asked") ||
    missing.includes("proof.superpowers") ||
    missing.includes("proof.uniqueness");

  let lead = "You are building the brief for your practice.";
  let detail = "LinkedIn is the start. The conversation fills what a profile cannot.";
  let action = { label: "Open your Practice Blueprint", href: "/coach/blueprint/blueprint" };
  let building = "Waiting on the brief before we draft a market and a campaign angle.";
  let milestone = "Complete the brief";

  if (proofOpen) {
    lead = "You are capturing the proof behind your practice.";
    detail = "Your next step is your best result for a business: the number before, the number after, and how long it took.";
    action = { label: "Add the result in your blueprint", href: "/coach/blueprint/about#s-story-results" };
    milestone = "One precise result";
  } else if (askedOpen) {
    lead = "You are turning experience into a position.";
    detail = "Your next step is the problems people already ask you to solve.";
    action = { label: "Continue the blueprint", href: "/coach/blueprint/about#s-story-results" };
    milestone = "Problems you already solve";
  } else if (!report) {
    lead = "You have enough for a first recommendation.";
    detail = "BCA is ready to draft the market options and the campaign angle.";
    action = { label: "Read your Practice Blueprint", href: "/coach/blueprint/market#s-market-options" };
    building = "Writing the recommendation from the brief.";
    milestone = "Recommendation drafted";
  } else if (!row.coach_reviewed_at) {
    lead = "You are preparing the Decision Call.";
    detail = "BCA has drafted your market options and a campaign angle. Your next step is to read them and note what feels off.";
    action = { label: "Review the recommendation", href: "/coach/blueprint/market#s-market-options" };
    building = "Market options and a campaign angle are drafted. The Decision Call locks them.";
    milestone = "You review the recommendation";
  } else if (row.status === "ready_to_build" || row.status === "building") {
    lead = "You are preparing to launch your first campaign.";
    detail = "Your Blueprint is the source. BCA builds LinkedIn, the campaign, follow-ups, and nurture from it.";
    action = { label: "See what is being built", href: "/coach/campaigns" };
    building = "LinkedIn, the first campaign, follow-ups, and nurture are queued.";
    milestone = "First campaign";
  } else {
    lead = "The brief is in. The Decision Call makes the choices.";
    detail = booked
      ? "Your call is booked. Read the recommendation before you join."
      : "Your next step is to book the Decision Call.";
    action = booked
      ? { label: "Read the recommendation", href: "/coach/blueprint/market#s-market-options" }
      : { label: "Book the Decision Call", href: "/welcome" };
    building = "Holding the recommendation until the call locks one market, one offer, and one angle.";
    milestone = "Decision Call";
  }

  const progress: string[] = [];
  if (row.linkedin_seeded_at) progress.push("LinkedIn imported");
  if (row.interview_completed_at) progress.push("Conversation captured");
  if (row.report_generated_at) progress.push("Recommendation drafted");
  if (row.coach_reviewed_at) progress.push("You reviewed the brief");
  if (!progress.length) progress.push("Blueprint opened");

  return {
    lead,
    detail,
    completion: `The blueprint is ${row.completeness_score}% captured.`,
    milestone,
    action,
    building,
    call: booked ? `Booked ${new Date(booked).toLocaleString()}` : "Not booked yet",
    recommendation: report?.experience_summary
      ? report.experience_summary.slice(0, 280)
      : "Not written yet.",
    blocker: missing[0] ? labelMissingField(missing[0]) : "Nothing is blocking the next step.",
    progress,
  };
}

