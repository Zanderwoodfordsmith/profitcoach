/**
 * Owner-language copy for the Profit System graphics. Kept free of React and path
 * aliases so both the app (profitSystemData) and the print pack (src/lib/printPack,
 * scripts/print-pack) read the same words.
 */

export type PillarKeyCopy = "vision" | "velocity" | "value";

export const PILLAR_TAGLINES: Record<PillarKeyCopy, string> = {
  vision: "Clarity about the future",
  velocity: "Speed of profit & growth",
  value: "Long-term value of the business",
};

/** Area id (1-9) -> transformation, "from" side and "to" side. */
export const AREA_TRANSFORMATIONS: Record<number, { from: string; to: string }> = {
  1: { from: "Foggy future", to: "Clear direction" },
  2: { from: "Busy tactics", to: "Deliberate strategy" },
  3: { from: "Endless to-dos", to: "90-day rhythm" },
  4: { from: "Tight cash", to: "Reliable margin" },
  5: { from: "Feast or famine", to: "Predictable demand" },
  6: { from: "Owner-dependent", to: "Runs without you" },
  7: { from: "Gut feel", to: "Numbers you trust" },
  8: { from: "Daily heroics", to: "Repeatable systems" },
  9: { from: "Doing it all", to: "Team runs the machine" },
};

/** One plain sentence per pillar, for hover cards on the roadmap. */
export const PILLAR_EXPLAINERS: Record<PillarKeyCopy, string> = {
  vision:
    "Get clear on where the business is going, how it wins and what to do this quarter.",
  velocity:
    "Make profit and cash come in faster, with steady sales and smooth delivery.",
  value:
    "Build a business that runs without the owner and is worth more every year.",
};

/** Area id (1-9) -> one plain sentence, for hover cards on the roadmap. */
export const AREA_EXPLAINERS: Record<number, string> = {
  1: "The owner knows where the business is going in the next three to five years, and the team knows it too.",
  2: "A clear plan to win: who you serve, what you sell and why people pick you.",
  3: "Big goals turn into 90-day plans, with a weekly meeting that keeps everyone on track.",
  4: "The business makes a healthy profit and always has the cash to pay its bills.",
  5: "A steady flow of good leads, and a sales process that turns them into customers.",
  6: "Customers get what they paid for, on time and done well, without the owner stepping in.",
  7: "A few key numbers, checked every week, show how the business is really doing.",
  8: "Written steps, the right software and some automation handle the repeat work.",
  9: "The right people in the right seats, led by managers who run the day to day.",
};
