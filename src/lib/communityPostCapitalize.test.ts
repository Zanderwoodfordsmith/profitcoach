import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tidyCommunityPostTitle } from "./communityPostCapitalize";

describe("tidyCommunityPostTitle", () => {
  it("turns all-capitals titles into sentence case", () => {
    const cases: [string, string][] = [
      ["YOU DON'T KNOW WHAT YOU DON'T KNOW", "You don't know what you don't know"],
      ["WHEN YOUR COMPETITORS STOP MARKETING, DO MORE", "When your competitors stop marketing, do more"],
      ["ONE STEP CLOSER TO WINNING A CLIENT BY CHRISTMAS!", "One step closer to winning a client by Christmas!"],
      ["DON'T MISS OUT", "Don't miss out"],
      [
        "MY VIP MESSAGES FAILED THE T.W.A.T. TEST - BUT NOT ANYMORE",
        "My VIP messages failed the T.W.A.T. test - but not anymore",
      ],
      [
        "35 YEARS OF QSR EXPERIENCE.  REAL BUSINESS RESULTS. A PASSION FOR DEVELOPING PEOPLE",
        "35 years of QSR experience.  Real business results. A passion for developing people",
      ],
      ["🏆 YOU’VE GOT TO BE IN IT TO WIN IT!", "🏆 You’ve got to be in it to win it!"],
      [
        "🚨 TWO CRACKING ACADEMY CALLS THIS WEEK - BOTH AT 4PM! 🚨",
        "🚨 Two cracking Academy calls this week - both at 4pm! 🚨",
      ],
      ["I'M BACK ON LINKEDIN", "I'm back on LinkedIn"],
    ];
    for (const [input, want] of cases) assert.equal(tidyCommunityPostTitle(input), want);
  });

  it("leaves titles with some lowercase, or a single word, alone", () => {
    const same = [
      "🚀 £307K REVENUE, £292K PROFIT AND A £6 MILLION SUCCESS STORY! 🚀 Today's Call at 4 pm with James Baker..",
      "📣 Today 4pm (UK): VIP Workshop - Build your list with me",
      "A slightly embarrassing win, but an important one!",
      "VIP",
      "HELP",
    ];
    for (const t of same) assert.equal(tidyCommunityPostTitle(t), t);
  });

  it("still capitalises the first letter of a normal title", () => {
    assert.equal(tidyCommunityPostTitle("stupid question"), "Stupid question");
  });
});
