"use client";

import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";

export const FAQ_TOPICS = ["Getting started", "Is it for me?", "Working together"];

/** The live site's fair questions, plus the basics. */
export const FAQS = [
  {
    topic: "Getting started",
    q: "What is the BOSS Score?",
    a: "Quick questions about how the business really runs, across all ten areas. You get a score out of 100, your level from Overwhelm to Owner, and what to work on first. It's free and takes about 3 minutes.",
  },
  {
    topic: "Getting started",
    q: "I don't have time.",
    a: "The score takes about 3 minutes. After that, the work goes to the areas with the biggest effect first, so your hours count.",
  },
  {
    topic: "Is it for me?",
    q: "I've tried business coaching before.",
    a: "Most coaching starts with advice. This starts with data: your score, your gaps and your level. The advice comes after, and it fits your business.",
  },
  {
    topic: "Is it for me?",
    q: "My business is already successful.",
    a: "Good. The question is whether it works without you. The score shows how much of that success depends on you being there.",
  },
  {
    topic: "Is it for me?",
    q: "My situation is different.",
    a: "That's why it starts with a diagnostic. Your plan comes from your answers across all ten areas.",
  },
  {
    topic: "Is it for me?",
    q: "I've tried everything.",
    a: "Then the useful question is what you tried, what changed, and where the real constraint sits. The score gives that conversation a starting point.",
  },
  {
    topic: "Working together",
    q: "I don't want another programme.",
    a: "Neither do we. The goal is a better-run business. The programme is only the vehicle.",
  },
  {
    topic: "Working together",
    q: "Do I need a coach?",
    a: "No. Your score and plan are yours to work through. If you want someone beside you, every Profit Coach works from the same BOSS Score and the same 50 playbooks.",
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
