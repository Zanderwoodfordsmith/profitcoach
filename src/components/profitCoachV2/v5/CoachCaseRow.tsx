import Image from "next/image";
import Link from "next/link";
import type { CoachCase } from "@/lib/profitCoachV2/cases";
import { SlideRow } from "./CaseRow";
import { shortText } from "./shortText";

/** Tall photo cards for coaches' case studies, each naming the coach and linking to the study on their site. */
export function CoachCaseRow({ items }: { items: CoachCase[] }) {
  return (
    <SlideRow label="results">
      {items.map((c) => (
        <Link key={c.href} className="v5-row-card" href={c.href}>
          {c.photo && <Image src={c.photo} alt="" fill sizes="340px" />}
          {c.sector && <span className="v5-row-tag">{c.sector}</span>}
          <span className="v5-row-copy">
            <span className="v5-row-title">{c.title}</span>
            <span className="v5-row-summary">{shortText(c.summary, 90)}</span>
            <span className="v2-row-coach">With Profit Coach {c.coach}</span>
          </span>
        </Link>
      ))}
    </SlideRow>
  );
}
