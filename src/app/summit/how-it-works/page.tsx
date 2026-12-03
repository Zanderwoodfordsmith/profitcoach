import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HowPage } from "@/components/summit/v5/HowPage";
import { summitMode, summitRobots } from "@/lib/summit/mode";

export const metadata: Metadata = {
  title: "How it works | John McCarthy, Summit Business",
  description:
    "Score your business, find the one thing holding your profit back on a Constraint Call, then fix it with a 90-day plan.",
  robots: summitRobots,
};

export default function HowItWorksPage() {
  if (!summitMode().enabled) notFound();
  return <HowPage />;
}
