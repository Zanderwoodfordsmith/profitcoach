"use client";

import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { CALL_MINUTES } from "../data";

export const FAQ_TOPICS = ["Getting started", "Is it for me?", "Working together", "Cost and results"];

export const FAQS = [
  {
    topic: "Getting started",
    q: "What is the BOSS Score?",
    a: "13 quick questions that give you a score out of 100 across the 10 areas of your business, from sales and cash to systems, your team and you as the owner. It's free and takes a few minutes.",
  },
  {
    topic: "Getting started",
    q: "What is the Constraint Call?",
    a: `Every business has one thing that holds back everything else. It might be pricing, cash, your team, or you. Fix that, and the whole business speeds up. The Constraint Call is where we find yours. It's ${CALL_MINUTES} minutes, one to one with me. We look at your BOSS Score if you've taken it, and I tell you the one to three things to do next. If I can't help, I'll tell you.`,
  },
  {
    topic: "Is it for me?",
    q: "Who do you work with?",
    a: "Owners of construction and trades businesses with a team, usually turning over £1m or more: builders, groundworks and civils, plumbing and heating, and the allied trades. I've also got results in food, property and accountancy. If you have a team and want more profit, I can help.",
  },
  {
    topic: "Is it for me?",
    q: "How do I know if coaching is right for me?",
    a: "Coaching isn't for everyone. It works for owners with an open mind who are looking for better ways of doing things, and who make decisions and act on them.",
  },
  {
    topic: "Working together",
    q: "What does coaching look like?",
    a: "Weekly sessions for the first four to six weeks, to find the quick wins. Then two 90-minute sessions a month, with me on the end of the phone in between. We start with the problem that hurts most, then work on the plan to grow profit and get your time back.",
  },
  {
    topic: "Working together",
    q: "Will you tell me what to do?",
    a: "I'll tell you what has worked for other owners, and I'll ask the hard questions. You always decide where your business goes. My job is to help you make the big calls faster and then hold you to them.",
  },
  {
    topic: "Cost and results",
    q: "What does it cost?",
    a: "The BOSS Score and the Constraint Call are free. If we work together, you'll know the full fee before you commit to anything. We agree it after the call, once we both know what's needed.",
  },
  {
    topic: "Cost and results",
    q: "How soon will I see a return?",
    a: "Nobody can promise results for a business they haven't seen yet. Most owners free up hours in the first few weeks, because we go after the quick wins first.",
  },
];

/** Topic tabs over an open-and-close list of questions. `chevron`: a small down arrow instead of the plus button. */
export function FaqList({ chevron = false }: { chevron?: boolean }) {
  const [topic, setTopic] = useState("All questions");
  const shown = topic === "All questions" ? FAQS : FAQS.filter((f) => f.topic === topic);

  return (
    <div className="v5-faq2">
      <div className="v5-tabs v5-faq2-tabs" role="group" aria-label="Filter questions by topic">
        {["All questions", ...FAQ_TOPICS].map((t) => (
          <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="v5-faq2-list">
        {shown.map((f, i) => (
          <details key={f.q} open={i === 0}>
            <summary>
              {f.q}
              <span className="v5-faq2-ic" aria-hidden>
                {chevron ? <ChevronDown /> : <Plus />}
              </span>
            </summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
